export interface ReviewPromptManifestEntry {
  readonly id: string;
  readonly fileName: string;
  readonly focusAreas: readonly string[];
}

export const REVIEW_PROMPT_MANIFEST: readonly ReviewPromptManifestEntry[] = [
  { id: "general-review", fileName: "general-review.md", focusAreas: ["correctness", "maintainability", "tests"] },
  { id: "security-review", fileName: "security-review.md", focusAreas: ["auth", "secrets", "injection", "unsafe defaults"] },
  { id: "performance-review", fileName: "performance-review.md", focusAreas: ["latency", "allocation", "n+1", "caching"] },
  { id: "reliability-review", fileName: "reliability-review.md", focusAreas: ["timeouts", "retries", "idempotency", "observability"] },
];
