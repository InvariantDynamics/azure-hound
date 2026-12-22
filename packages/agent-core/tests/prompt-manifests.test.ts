import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadPromptManifestFromRepository, renderPromptTemplate } from "../src/prompt-manifests.js";

describe("prompt manifest loader", () => {
  it("loads markdown prompts from .agent/prompts with stable ordering", async () => {
    const root = await mkdtemp(resolve(tmpdir(), "agent-core-prompts-"));
    const promptDirectory = resolve(root, ".agent/prompts");
    await mkdir(promptDirectory, { recursive: true });
    await writeFile(resolve(promptDirectory, "security-review.md"), "# Security Review\nProject: {{projectName}}\n");
    await writeFile(resolve(promptDirectory, "architecture.md"), "# Architecture\nReview {{projectName}} architecture.\n");

    const manifest = await loadPromptManifestFromRepository(root, {
      variables: { projectName: "threat-hound" },
    });

    expect(manifest.promptDirectory).toBe(promptDirectory);
    expect(manifest.prompts.map((prompt) => prompt.id)).toEqual(["architecture", "security-review"]);
    expect(manifest.prompts.map((prompt) => prompt.source)).toEqual(["file", "file"]);
    expect(manifest.prompts[0].markdown).toContain("threat-hound");
  });

  it("substitutes variables and leaves missing variables intact", () => {
    const rendered = renderPromptTemplate("Project {{ projectName }} uses {{missing}}.", {
      projectName: "threat-hound",
    });

    expect(rendered).toBe("Project threat-hound uses {{missing}}.");
  });

  it("falls back to embedded defaults when prompt files are missing", async () => {
    const root = await mkdtemp(resolve(tmpdir(), "agent-core-prompts-"));

    const manifest = await loadPromptManifestFromRepository(root, {
      variables: { projectName: "threat-hound" },
    });

    expect(manifest.prompts.length).toBeGreaterThan(0);
    expect(manifest.prompts.every((prompt) => prompt.source === "default")).toBe(true);
    expect(manifest.prompts[0].markdown).toContain("threat-hound");
  });
});
