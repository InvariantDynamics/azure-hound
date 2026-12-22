import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { runAdoReview } from "../src/index.js";

describe("ADO reviewer shell", () => {
  it("uses agent-core review engine with Claude as default model", async () => {
    const root = await mkdtemp(resolve(tmpdir(), "ado-reviewer-"));
    await mkdir(resolve(root, "src"), { recursive: true });
    await writeFile(resolve(root, "src/app.ts"), "export const value = 1;\n");

    const result = await runAdoReview({
      repoRoot: root,
      filePaths: ["src/app.ts"],
      reviewedAt: "2026-01-01T00:00:00.000Z",
    });

    expect(result.providerId).toBe("claude:claude-3-5-sonnet-latest");
    expect(result.summary).toContain("claude model provider");
    expect(result.findings).toEqual([]);
    expect(result.reviewedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("can select another model provider", async () => {
    const root = await mkdtemp(resolve(tmpdir(), "ado-reviewer-"));
    await mkdir(resolve(root, "src"), { recursive: true });
    await writeFile(resolve(root, "src/app.ts"), "export const value = 1;\n");

    const result = await runAdoReview({ repoRoot: root, filePaths: ["src/app.ts"], modelKind: "openai" });

    expect(result.providerId).toBe("openai:gpt-4.1");
  });
});
