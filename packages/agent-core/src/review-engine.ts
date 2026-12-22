import { createReviewModelProvider, type ReviewFile, type ReviewFinding, type ReviewModelProvider } from "./model-provider.js";

export interface RunCodeReviewInput {
  readonly files: readonly ReviewFile[];
  readonly prompt: string;
  readonly context?: string;
  readonly modelProvider?: ReviewModelProvider;
  readonly reviewedAt?: string;
}

export interface CodeReviewResult {
  readonly providerId: string;
  readonly model: string;
  readonly reviewedAt: string;
  readonly summary: string;
  readonly findings: readonly ReviewFinding[];
  readonly raw?: unknown;
}

function normalizeFindings(findings: readonly ReviewFinding[] | undefined): readonly ReviewFinding[] {
  return (findings ?? []).map((finding, index) => ({
    ...finding,
    id: finding.id.length > 0 ? finding.id : `finding-${index + 1}`,
  }));
}

export async function runCodeReview(input: RunCodeReviewInput): Promise<CodeReviewResult> {
  if (input.files.length === 0) {
    throw new Error("runCodeReview requires at least one file.");
  }

  const modelProvider = input.modelProvider ?? createReviewModelProvider();
  const response = await modelProvider.review({
    prompt: input.prompt,
    context: input.context,
    files: input.files,
  });

  return {
    providerId: modelProvider.id,
    model: modelProvider.model,
    reviewedAt: input.reviewedAt ?? new Date().toISOString(),
    summary: response.summary,
    findings: normalizeFindings(response.findings),
    raw: response.raw,
  };
}
