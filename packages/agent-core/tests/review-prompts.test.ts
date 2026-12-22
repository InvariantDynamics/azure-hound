import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadPromptManifestFromRepository } from "../src/prompt-manifests.js";
import { REVIEW_PROMPT_MANIFEST } from "../src/prompts/index.js";

describe("review prompt templates", () => {
  it("lists prompt files in the manifest", async () => {
    expect(REVIEW_PROMPT_MANIFEST.map((entry) => entry.id)).toEqual([
      "general-review",
      "security-review",
      "performance-review",
      "reliability-review",
    ]);

    for (const entry of REVIEW_PROMPT_MANIFEST) {
      const content = await readFile(resolve(process.cwd(), "src/prompts", entry.fileName), "utf8");
      expect(content.startsWith("# ")).toBe(true);
    }
  });

  it("loads prompt files through the prompt manifest loader", async () => {
    const manifest = await loadPromptManifestFromRepository(process.cwd(), {
      promptDirectory: resolve(process.cwd(), "src/prompts"),
    });

    expect(manifest.prompts.map((prompt) => prompt.id)).toContain("security-review");
    expect(manifest.prompts.find((prompt) => prompt.id === "security-review")?.markdown).toContain("authentication");
  });
});
