import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { buildContextPackFromRepository, buildContextPackFromSources } from "../src/context-pack.js";

describe("context pack builder", () => {
  it("includes expected sections for architecture, commands, provider contracts, auth, and testing", () => {
    const pack = buildContextPackFromSources(
      {
        readme: [
          "## Implemented Architecture",
          "- **API Gateway** (`apps/api`)",
          "",
          "## Data Stores",
          "- PostgreSQL",
          "",
          "## Quality Gates",
          "- Typecheck: `npm run typecheck`",
          "",
          "## Notes",
          "- API authentication now validates Entra bearer tokens.",
        ].join("\n"),
        rootPackageJson: JSON.stringify(
          {
            scripts: {
              build: "npm run build --workspaces",
              test: "npm run test --workspaces --if-present",
              typecheck: "npm run typecheck --workspaces --if-present",
              lint: "npm run lint --workspaces --if-present",
            },
          },
          null,
          2,
        ),
        providerContractSource: 'export type ProviderId = "azure" | "cloudflare" | "proofpoint";',
        providerDefinitions: [
          'export const azureProviderDefinition = { id: "azure", supportsInventory: true, supportsEvents: true, supportsRemediation: true };',
          'export const cloudflareProviderDefinition = { id: "cloudflare", supportsInventory: true, supportsEvents: false, supportsRemediation: false };',
        ],
        authSources: [
          'const mode = (process.env.AUTH_MODE ?? "entra").toLowerCase();',
          'export type AuthMode = "entra" | "header";',
        ],
      },
      "2026-01-01T00:00:00.000Z",
    );

    expect(pack.markdown).toContain("# Agent Context Pack");
    expect(pack.markdown).toContain("## Architecture");
    expect(pack.markdown).toContain("## Commands");
    expect(pack.markdown).toContain("## Provider Contracts");
    expect(pack.markdown).toContain("## Auth");
    expect(pack.markdown).toContain("## Testing");
    expect(pack.markdown).toContain("`azure`");
    expect(pack.markdown).toContain("`cloudflare`");
    expect(pack.markdown).toContain("AUTH_MODE");
  });

  it("keeps section ordering stable", () => {
    const pack = buildContextPackFromSources({}, "2026-01-01T00:00:00.000Z");
    const sectionIds = pack.sections.map((section) => section.id);

    expect(sectionIds).toEqual(["architecture", "commands", "provider-contracts", "auth", "testing"]);

    const architectureIndex = pack.markdown.indexOf("## Architecture");
    const commandsIndex = pack.markdown.indexOf("## Commands");
    const providerContractsIndex = pack.markdown.indexOf("## Provider Contracts");
    const authIndex = pack.markdown.indexOf("## Auth");
    const testingIndex = pack.markdown.indexOf("## Testing");

    expect(architectureIndex).toBeLessThan(commandsIndex);
    expect(commandsIndex).toBeLessThan(providerContractsIndex);
    expect(providerContractsIndex).toBeLessThan(authIndex);
    expect(authIndex).toBeLessThan(testingIndex);
  });

  it("handles missing optional inputs gracefully", () => {
    const pack = buildContextPackFromSources({ rootPackageJson: "{}" }, "2026-01-01T00:00:00.000Z");

    expect(pack.markdown).toContain("No architecture metadata found.");
    expect(pack.markdown).toContain("No provider contract metadata found.");
    expect(pack.markdown).toContain("No auth code metadata found.");
    expect(pack.markdown).toContain("No testing metadata found.");
  });

  it("builds from repository files deterministically", async () => {
    const root = await mkdtemp(resolve(tmpdir(), "agent-core-context-pack-"));
    await mkdir(resolve(root, "packages/contracts/src/providers"), { recursive: true });
    await mkdir(resolve(root, "packages/core/src/providers/cloudflare"), { recursive: true });
    await mkdir(resolve(root, "apps/api/src"), { recursive: true });

    await writeFile(resolve(root, "README.md"), "## Implemented Architecture\n- API\n\n## Quality Gates\n- Unit tests\n");
    await writeFile(resolve(root, "package.json"), JSON.stringify({ scripts: { test: "vitest run", build: "tsc" } }));
    await writeFile(
      resolve(root, "packages/contracts/src/providers/provider.ts"),
      'export type ProviderId = "azure" | "cloudflare";',
    );
    await writeFile(
      resolve(root, "packages/core/src/providers/azure.ts"),
      'export const azureProviderDefinition = { id: "azure", supportsInventory: true, supportsEvents: true, supportsRemediation: true };',
    );
    await writeFile(
      resolve(root, "packages/core/src/providers/cloudflare/cloudflare-provider.ts"),
      'export const cloudflareProviderDefinition = { id: "cloudflare", supportsInventory: true, supportsEvents: false, supportsRemediation: false };',
    );
    await writeFile(resolve(root, "apps/api/src/config.ts"), 'const mode = process.env.AUTH_MODE ?? "entra";');
    await writeFile(resolve(root, "apps/api/src/auth.ts"), 'export type AuthMode = "entra" | "header";');

    const pack = await buildContextPackFromRepository(root, "2026-01-01T00:00:00.000Z");
    expect(pack.markdown).toContain("Generated At: 2026-01-01T00:00:00.000Z");
    expect(pack.markdown).toContain("`azure`");
    expect(pack.markdown).toContain("`cloudflare`");
    expect(pack.markdown).toContain("AUTH_MODE");
  });
});
