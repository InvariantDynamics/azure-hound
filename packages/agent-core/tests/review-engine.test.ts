import { describe, expect, it } from "vitest";
import { createReviewModelProvider, createStaticReviewModelProvider } from "../src/model-provider.js";
import { runCodeReview } from "../src/review-engine.js";

describe("review engine", () => {
  it("runs standalone review with injected model provider", async () => {
    const modelProvider = createStaticReviewModelProvider({
      summary: "Found one issue.",
      findings: [
        {
          id: "security-1",
          severity: "high",
          category: "security",
          message: "Avoid logging secrets.",
          filePath: "src/app.ts",
          line: 12,
        },
      ],
    });

    const result = await runCodeReview({
      prompt: "Review for security.",
      reviewedAt: "2026-01-01T00:00:00.000Z",
      files: [{ path: "src/app.ts", content: "console.log(secret);" }],
      modelProvider,
    });

    expect(result.providerId).toBe("mock:mock-review-model");
    expect(result.summary).toBe("Found one issue.");
    expect(result.findings).toHaveLength(1);
    expect(result.findings[0].severity).toBe("high");
    expect(result.reviewedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("supports multiple model provider kinds through factory", () => {
    expect(createReviewModelProvider({ kind: "claude" }).kind).toBe("claude");
    expect(createReviewModelProvider({ kind: "openai" }).kind).toBe("openai");
    expect(createReviewModelProvider({ kind: "local" }).kind).toBe("local");
    expect(createReviewModelProvider({ kind: "mock" }).kind).toBe("mock");
  });

  it("requires at least one file", async () => {
    await expect(runCodeReview({ prompt: "Review", files: [] })).rejects.toThrow("at least one file");
  });
});
