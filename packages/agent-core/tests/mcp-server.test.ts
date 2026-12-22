import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createMcpServer } from "../src/mcp-server.js";
import { DENIED_MCP_TOOL_NAMES, listSafeMcpTools } from "../src/mcp-tools/index.js";
import { createMcpToolPolicy } from "../src/tool-policy.js";

async function createFixtureRepo(): Promise<string> {
  const root = await mkdtemp(resolve(tmpdir(), "agent-core-mcp-"));
  await mkdir(resolve(root, "packages/contracts/src/providers"), { recursive: true });
  await mkdir(resolve(root, "packages/core/src/providers/cloudflare"), { recursive: true });
  await mkdir(resolve(root, "packages/data/migrations"), { recursive: true });
  await mkdir(resolve(root, "packages/data/src"), { recursive: true });
  await mkdir(resolve(root, "apps/api/src"), { recursive: true });

  await writeFile(resolve(root, "README.md"), "## Implemented Architecture\n- API\n\n## Quality Gates\n- npm run test\n");
  await writeFile(resolve(root, "package.json"), JSON.stringify({ scripts: { test: "vitest run", typecheck: "tsc --noEmit" } }));
  await writeFile(resolve(root, "packages/contracts/src/providers/provider.ts"), 'export type ProviderId = "azure" | "cloudflare";');
  await writeFile(
    resolve(root, "packages/core/src/providers/azure.ts"),
    'export const azureProviderDefinition = { id: "azure", supportsInventory: true, supportsEvents: true, supportsRemediation: true };',
  );
  await writeFile(
    resolve(root, "packages/core/src/providers/cloudflare/cloudflare-provider.ts"),
    'export const cloudflareProviderDefinition = { id: "cloudflare", supportsInventory: true, supportsEvents: false, supportsRemediation: false };',
  );
  await writeFile(resolve(root, "packages/data/migrations/001_init.sql"), "CREATE TABLE IF NOT EXISTS provider_resources (id text);\n");
  await writeFile(
    resolve(root, "packages/data/src/seed.ts"),
    'export const PORTAL_REGISTRY_SEED_ENTRIES = [{ id: "portal-seed-cloudflare-dashboard", key: "cloudflare.dashboard", title: "Cloudflare Dashboard", provider: "cloudflare", category: "portal", urlTemplate: "https://dash.cloudflare.com" }];',
  );
  await writeFile(resolve(root, "apps/api/src/config.ts"), 'const mode = process.env.AUTH_MODE ?? "entra";');
  await writeFile(resolve(root, "apps/api/src/auth.ts"), 'export type AuthMode = "entra" | "header";');

  return root;
}

describe("mcp server", () => {
  it("responds to initialize with tools capability", async () => {
    const server = createMcpServer({ repoRoot: await createFixtureRepo() });

    const response = await server.handleRequest({ jsonrpc: "2.0", id: 1, method: "initialize" });

    expect(response).toEqual({
      jsonrpc: "2.0",
      id: 1,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "threat-hound-agent-core", version: "0.1.0" },
      },
    });
  });

  it("lists safe tools without destructive tools", async () => {
    const server = createMcpServer({ repoRoot: await createFixtureRepo() });

    const response = await server.handleRequest({ jsonrpc: "2.0", id: "tools", method: "tools/list" });

    expect(response?.jsonrpc).toBe("2.0");
    expect(listSafeMcpTools().map((tool) => tool.name)).toEqual([
      "repo_context_get",
      "provider_contracts_get",
      "data_schema_get",
      "test_commands_get",
      "portal_registry_get",
    ]);
    for (const deniedTool of DENIED_MCP_TOOL_NAMES) {
      expect(JSON.stringify(response)).not.toContain(deniedTool);
    }
  });

  it("returns safe tool data from repository metadata", async () => {
    const server = createMcpServer({ repoRoot: await createFixtureRepo() });

    const providerResponse = await server.handleRequest({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "provider_contracts_get" } });
    const schemaResponse = await server.handleRequest({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "data_schema_get" } });
    const testResponse = await server.handleRequest({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "test_commands_get" } });
    const portalResponse = await server.handleRequest({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "portal_registry_get" } });

    expect(JSON.stringify(providerResponse)).toContain("cloudflare");
    expect(JSON.stringify(schemaResponse)).toContain("provider_resources");
    expect(JSON.stringify(testResponse)).toContain("npm run test");
    expect(JSON.stringify(portalResponse)).toContain("cloudflare.dashboard");
  });

  it("rejects unknown or denied tool calls with typed errors", async () => {
    const server = createMcpServer({ repoRoot: await createFixtureRepo() });

    const deniedResponse = await server.handleRequest({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "secret_read" } });
    const unknownResponse = await server.handleRequest({ jsonrpc: "2.0", id: 7, method: "unknown/method" });

    expect(deniedResponse).toEqual({
      jsonrpc: "2.0",
      id: 6,
      error: { code: -32602, message: "Permission denied: MCP tool 'secret_read' is not exposed by the active tool policy." },
    });
    expect(unknownResponse).toEqual({
      jsonrpc: "2.0",
      id: 7,
      error: { code: -32601, message: "Method not found: unknown/method" },
    });
  });

  it("applies configured tool policy to list and call requests", async () => {
    const server = createMcpServer({
      repoRoot: await createFixtureRepo(),
      toolPolicy: createMcpToolPolicy({ allowedTools: ["repo_context_get"], deniedTools: ["provider_contracts_get"] }),
    });

    const listResponse = await server.handleRequest({ jsonrpc: "2.0", id: 8, method: "tools/list" });
    const deniedResponse = await server.handleRequest({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "provider_contracts_get" } });

    expect(JSON.stringify(listResponse)).toContain("repo_context_get");
    expect(JSON.stringify(listResponse)).not.toContain("provider_contracts_get");
    expect(deniedResponse).toEqual({
      jsonrpc: "2.0",
      id: 9,
      error: { code: -32602, message: "Permission denied: MCP tool 'provider_contracts_get' is not exposed by the active tool policy." },
    });
  });
});
