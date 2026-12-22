import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function findRepoRoot(): string {
  const candidates = [process.env.INIT_CWD, resolve(process.cwd(), "../.."), process.cwd()].filter(
    (candidate): candidate is string => typeof candidate === "string" && candidate.length > 0,
  );

  const repoRoot = candidates.find((candidate) => existsSync(resolve(candidate, ".agent/agent.manifest.yml")));
  if (!repoRoot) {
    throw new Error("Unable to locate .agent/agent.manifest.yml");
  }

  return repoRoot;
}

describe("canonical agent manifest", () => {
  it("defines project metadata, commands, rules, and MCP safe tools", async () => {
    const manifest = await readFile(resolve(findRepoRoot(), ".agent/agent.manifest.yml"), "utf8");

    expect(manifest).toContain("name: threat-hound");
    expect(manifest).toContain("build: npm run build --workspaces --if-present");
    expect(manifest).toContain("typecheck: npm run typecheck --workspaces --if-present");
    expect(manifest).toContain("test: npm run test --workspaces --if-present");
    expect(manifest).toContain("providerBoundaries:");
    expect(manifest).toContain("auth:");
    expect(manifest).toContain("safeTools:");
    expect(manifest).toContain("repo_context_get");
    expect(manifest).toContain("remediation_execute");
  });

  it("includes required context stub files", async () => {
    const repoRoot = findRepoRoot();
    const contextFiles = ["architecture.md", "commands.md", "provider-contracts.md", "auth-and-pim.md", "testing.md"];

    for (const fileName of contextFiles) {
      const context = await readFile(resolve(repoRoot, ".agent/context", fileName), "utf8");
      expect(context.startsWith("# ")).toBe(true);
    }
  });
});
