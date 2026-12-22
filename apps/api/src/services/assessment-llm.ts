import type { RiskAssessment } from "@threat-hound/core";

export type AssessmentLlmConfig = {
  provider: "openai-compatible";
  apiKey: string;
  baseUrl: string;
  model: string;
};

export type RiskAssessmentNarrative = {
  executiveSummary: string;
  analystNotes: string;
  priorityFocus: string[];
  disclaimer: string;
  generatedAt: string;
};

export type NarrativeGenerationResult = {
  narrative: RiskAssessmentNarrative | null;
  status: "generated" | "not-configured" | "failed";
  error?: string;
  provider?: string;
  model?: string;
};

export interface AssessmentNarrativeService {
  generateNarrative(assessment: RiskAssessment): Promise<NarrativeGenerationResult>;
}

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
};

export function createAssessmentNarrativeService(
  config?: AssessmentLlmConfig,
): AssessmentNarrativeService {
  if (!config) {
    return {
      async generateNarrative() {
        return {
          narrative: null,
          status: "not-configured",
        };
      },
    };
  }

  return {
    async generateNarrative(assessment) {
      try {
        const response = await fetch(`${config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            temperature: 0.2,
            messages: [
              {
                role: "system",
                content:
                  "You are a cloud security assessor. Return JSON only with keys executiveSummary, analystNotes, priorityFocus, disclaimer. Keep it grounded in the provided assessment data.",
              },
              {
                role: "user",
                content: JSON.stringify({
                  task: "Summarize this Azure risk assessment for an analyst-ready report.",
                  assessment,
                }),
              },
            ],
          }),
        });

        if (!response.ok) {
          const detail = await response.text();
          throw new Error(detail.trim() || `LLM request failed (${response.status})`);
        }

        const payload = (await response.json()) as ChatCompletionResponse;
        const content = readMessageContent(payload.choices?.[0]?.message?.content);
        if (!content) {
          throw new Error("LLM response did not include any content");
        }

        const parsed = JSON.parse(extractJsonObject(content)) as Partial<RiskAssessmentNarrative>;
        const narrative = normalizeNarrative(parsed);

        return {
          narrative,
          status: "generated",
          provider: config.provider,
          model: config.model,
        };
      } catch (error) {
        return {
          narrative: null,
          status: "failed",
          error: error instanceof Error ? error.message : "Unknown LLM error",
          provider: config.provider,
          model: config.model,
        };
      }
    },
  };
}

function readMessageContent(
  content: string | Array<{ type?: string; text?: string }> | undefined,
): string {
  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map((item) => item.text?.trim() ?? "")
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  return "";
}

function extractJsonObject(content: string): string {
  const start = content.indexOf("{");
  const end = content.lastIndexOf("}");

  if (start === -1 || end === -1 || end < start) {
    throw new Error("LLM response did not contain a JSON object");
  }

  return content.slice(start, end + 1);
}

function normalizeNarrative(value: Partial<RiskAssessmentNarrative>): RiskAssessmentNarrative {
  const priorityFocus = Array.isArray(value.priorityFocus)
    ? value.priorityFocus.map((item) => String(item).trim()).filter(Boolean).slice(0, 5)
    : [];
  const executiveSummary = String(value.executiveSummary ?? "").trim();
  const analystNotes = String(value.analystNotes ?? "").trim();

  if (!executiveSummary || !analystNotes) {
    throw new Error("LLM response omitted required narrative fields");
  }

  return {
    executiveSummary,
    analystNotes,
    priorityFocus,
    disclaimer:
      String(value.disclaimer ?? "").trim()
      || "Generated narrative must be reviewed against the deterministic assessment evidence before distribution.",
    generatedAt: new Date().toISOString(),
  };
}
