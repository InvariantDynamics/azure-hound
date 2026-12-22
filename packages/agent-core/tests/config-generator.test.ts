import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_CONFIG_TARGETS, generateAgentConfig, installAgentConfig, isAgentConfigTarget, loadAgentManifestConfig } from "../src/config-generator.js";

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
  const root = await mkdtemp(resolve(tmpdir(), "agent-core-config-"));
  await writeFile(resolve(root, ".agent.manifest-placeholder"), "");
  await writeFile(resolve(root, "agent.manifest.yml"), MANIFEST);
  return root;
}

describe("agent config generator", () => {
  it("loads canonical manifest values", async () => {
    const root = await createRepoWithManifest();

    const manifest = await loadAgentManifestConfig(root, resolve(root, "agent.manifest.yml"));

    expect(manifest.projectName).toBe("threat-hound");
    expect(manifest.commands.test).toBe("npm run test --workspaces --if-present");
    expect(manifest.mcp.command).toBe("node");
    expect(manifest.mcp.args).toEqual(["dist/agent-core/src/mcp-server.js"]);
    expect(manifest.mcp.safeTools).toContain("repo_context_get");
    expect(manifest.mcp.deniedTools).toContain("remediation_execute");
  });

  it("generates configs for all supported targets", async () => {
    const root = await createRepoWithManifest();

    for (const target of AGENT_CONFIG_TARGETS) {
      const generated = await generateAgentConfig(root, target, { manifestPath: resolve(root, "agent.manifest.yml") });
      expect(generated.target).toBe(target);
      expect(generated.content).toContain("dist/agent-core/src/mcp-server.js");
      expect(generated.content).toContain("repo_context_get");
      expect(generated.content).toContain("remediation_execute");
    }
  });

  it("writes target config files", async () => {
    const root = await createRepoWithManifest();

    const generated = await installAgentConfig(root, "codex", { manifestPath: resolve(root, "agent.manifest.yml") });
    const config = await readFile(generated.path, "utf8");

    expect(generated.path).toBe(resolve(root, ".codex/config.toml"));
    expect(config).toContain("[mcp_servers.threat_hound]");
    expect(config).toContain('command = "node"');
  });

  it("validates supported targets", () => {
    expect(isAgentConfigTarget("codex")).toBe(true);
    expect(isAgentConfigTarget("unknown")).toBe(false);
  });
});
