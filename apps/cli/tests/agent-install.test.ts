import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { run } from "../src/index.js";

const MANIFEST = `version: 1
project:
  name: threat-hound
commands:
  build: npm run build --workspaces --if-present
  typecheck: npm run typecheck --workspaces --if-present
  test: npm run test --workspaces --if-present
mcp:
  server:
    module: dist/agent-core/src/mcp-server.js
  safeTools:
    - repo_context_get
    - provider_contracts_get
  deniedTools:
    - secret_read
    - remediation_execute
`;

async function createRepoWithManifest(): Promise<string> {
  const root = await mkdtemp(resolve(tmpdir(), "threat-hound-agent-install-"));
  await mkdir(resolve(root, ".agent"), { recursive: true });
  await writeFile(resolve(root, ".agent/agent.manifest.yml"), MANIFEST);
  return root;
}

describe("agent install command", () => {
  it("generates target agent config", async () => {
    const repoRoot = await createRepoWithManifest();
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["agent", "install", "--target", "codex", "--repo-root", repoRoot]);

    expect(code).toBe(0);
    const config = await readFile(resolve(repoRoot, ".codex/config.toml"), "utf8");
    expect(config).toContain("dist/agent-core/src/mcp-server.js");
    expect(config).toContain("repo_context_get");
    expect(config).toContain("remediation_execute");
    expect(consoleSpy.mock.calls[0][0]).toContain("Agent config written to");

    consoleSpy.mockRestore();
  });

  it("rejects unknown targets", async () => {
    const repoRoot = await createRepoWithManifest();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["agent", "install", "--target", "unknown", "--repo-root", repoRoot]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown agent target");

    errorSpy.mockRestore();
  });
});
