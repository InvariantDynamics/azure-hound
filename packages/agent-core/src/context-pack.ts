import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

export interface ContextPackSection {
  readonly id: "architecture" | "commands" | "provider-contracts" | "auth" | "testing";
  readonly title: string;
  readonly markdown: string;
}

export interface AgentContextPack {
  readonly generatedAt: string;
  readonly sections: readonly ContextPackSection[];
  readonly markdown: string;
}

export interface ContextPackSources {
  readonly readme?: string;
  readonly rootPackageJson?: string;
  readonly providerContractSource?: string;
  readonly providerDefinitions?: readonly string[];
  readonly authSources?: readonly string[];
}

const SECTION_ORDER: readonly ContextPackSection["id"][] = [
  "architecture",
  "commands",
  "provider-contracts",
  "auth",
  "testing",
] as const;

function parseJsonScripts(packageJson: string | undefined): Record<string, string> {
  if (!packageJson) {
    return {};
  }

  try {
    const parsed = JSON.parse(packageJson) as { scripts?: Record<string, string> };
    return parsed.scripts ?? {};
  } catch {
    return {};
  }
}

function extractReadmeSection(readme: string | undefined, heading: string): string[] {
  if (!readme) {
    return [];
  }

  const lines = readme.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim().toLowerCase() === `## ${heading.toLowerCase()}`);
  if (start === -1) {
    return [];
  }

  const body: string[] = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.startsWith("## ")) {
      break;
    }
    body.push(line);
  }

  return body;
}

function compact(lines: readonly string[]): string[] {
  const trimmed = lines.map((line) => line.trimEnd());
  while (trimmed.length > 0 && trimmed[0].trim().length === 0) {
    trimmed.shift();
  }
  while (trimmed.length > 0 && trimmed[trimmed.length - 1].trim().length === 0) {
    trimmed.pop();
  }
  return trimmed;
}

function buildArchitectureSection(readme: string | undefined): ContextPackSection {
  const implementedArchitecture = compact(extractReadmeSection(readme, "Implemented Architecture"));
  const monorepoLayout = compact(extractReadmeSection(readme, "Monorepo Layout"));
  const dataStores = compact(extractReadmeSection(readme, "Data Stores"));
  const lines: string[] = ["## Architecture", ""];

  if (implementedArchitecture.length > 0) {
    lines.push("### Implemented Architecture", ...implementedArchitecture, "");
  }
  if (monorepoLayout.length > 0) {
    lines.push("### Monorepo Layout", ...monorepoLayout, "");
  }
  if (dataStores.length > 0) {
    lines.push("### Data Stores", ...dataStores, "");
  }

  if (implementedArchitecture.length === 0 && monorepoLayout.length === 0 && dataStores.length === 0) {
    lines.push("No architecture metadata found.");
  }

  return {
    id: "architecture",
    title: "Architecture",
    markdown: compact(lines).join("\n"),
  };
}

function buildCommandsSection(packageJson: string | undefined): ContextPackSection {
  const scripts = parseJsonScripts(packageJson);
  const scriptNames = Object.keys(scripts).sort((a, b) => a.localeCompare(b));
  const lines: string[] = ["## Commands", ""];

  if (scriptNames.length === 0) {
    lines.push("No command metadata found.");
  } else {
    for (const scriptName of scriptNames) {
      lines.push(`- \`${scriptName}\`: \`${scripts[scriptName]}\``);
    }
  }

  return {
    id: "commands",
    title: "Commands",
    markdown: lines.join("\n"),
  };
}

function extractProviderIds(contractSource: string | undefined): string[] {
  if (!contractSource) {
    return [];
  }

  const unionMatch = contractSource.match(/export type ProviderId\s*=\s*([^;]+);/m);
  if (!unionMatch) {
    return [];
  }

  return Array.from(unionMatch[1].matchAll(/"([^"]+)"/g)).map((match) => match[1]);
}

function extractProviderCapabilities(definitionSources: readonly string[]): string[] {
  const summaries: string[] = [];

  for (const source of definitionSources) {
    const id = source.match(/id:\s*"([^"]+)"/)?.[1];
    if (!id) {
      continue;
    }

    const inventory = source.match(/supportsInventory:\s*(true|false)/)?.[1] ?? "unknown";
    const events = source.match(/supportsEvents:\s*(true|false)/)?.[1] ?? "unknown";
    const remediation = source.match(/supportsRemediation:\s*(true|false)/)?.[1] ?? "unknown";
    summaries.push(`- \`${id}\`: inventory=${inventory}, events=${events}, remediation=${remediation}`);
  }

  return summaries.sort((a, b) => a.localeCompare(b));
}

function buildProviderContractsSection(
  contractSource: string | undefined,
  definitionSources: readonly string[] | undefined,
): ContextPackSection {
  const providerIds = extractProviderIds(contractSource).sort((a, b) => a.localeCompare(b));
  const capabilities = extractProviderCapabilities(definitionSources ?? []);
  const lines: string[] = ["## Provider Contracts", ""];

  if (providerIds.length === 0) {
    lines.push("No provider contract metadata found.");
  } else {
    lines.push("### Provider IDs");
    lines.push(...providerIds.map((id) => `- \`${id}\``));
  }

  lines.push("");
  lines.push("### Provider Capabilities");
  if (capabilities.length === 0) {
    lines.push("No provider capability metadata found.");
  } else {
    lines.push(...capabilities);
  }

  return {
    id: "provider-contracts",
    title: "Provider Contracts",
    markdown: lines.join("\n"),
  };
}

function buildAuthSection(readme: string | undefined, authSources: readonly string[] | undefined): ContextPackSection {
  const authLines = compact(
    extractReadmeSection(readme, "Notes").filter((line) => {
      const lower = line.toLowerCase();
      return lower.includes("auth") || lower.includes("entra") || lower.includes("header");
    }),
  );

  const sourceSignals = new Set<string>();
  for (const source of authSources ?? []) {
    for (const line of source.split(/\r?\n/)) {
      if (line.includes("AUTH_") || line.includes("AuthMode") || line.includes("entra") || line.includes("header")) {
        sourceSignals.add(line.trim());
      }
    }
  }

  const lines: string[] = ["## Auth", ""];
  if (authLines.length > 0) {
    lines.push("### README Notes", ...authLines, "");
  }

  lines.push("### Code Signals");
  if (sourceSignals.size === 0) {
    lines.push("No auth code metadata found.");
  } else {
    for (const signal of Array.from(sourceSignals).sort((a, b) => a.localeCompare(b))) {
      lines.push(`- \`${signal}\``);
    }
  }

  return {
    id: "auth",
    title: "Auth",
    markdown: lines.join("\n"),
  };
}

function buildTestingSection(readme: string | undefined, packageJson: string | undefined): ContextPackSection {
  const qualityGates = compact(extractReadmeSection(readme, "Quality Gates")).filter((line) => line.startsWith("- "));
  const scripts = parseJsonScripts(packageJson);
  const testingScriptNames = Object.keys(scripts)
    .filter((name) => ["test", "typecheck", "lint", "build"].includes(name))
    .sort((a, b) => a.localeCompare(b));

  const lines: string[] = ["## Testing", "", "### Quality Gates", ...(qualityGates.length > 0 ? qualityGates : ["No testing metadata found."]), "", "### Script Commands"];

  if (testingScriptNames.length === 0) {
    lines.push("No testing scripts found.");
  } else {
    for (const script of testingScriptNames) {
      lines.push(`- \`npm run ${script}\`: \`${scripts[script]}\``);
    }
  }

  return {
    id: "testing",
    title: "Testing",
    markdown: lines.join("\n"),
  };
}

export function buildContextPackFromSources(sources: ContextPackSources, generatedAt: string = new Date().toISOString()): AgentContextPack {
  const sectionsById: Record<ContextPackSection["id"], ContextPackSection> = {
    architecture: buildArchitectureSection(sources.readme),
    commands: buildCommandsSection(sources.rootPackageJson),
    "provider-contracts": buildProviderContractsSection(sources.providerContractSource, sources.providerDefinitions),
    auth: buildAuthSection(sources.readme, sources.authSources),
    testing: buildTestingSection(sources.readme, sources.rootPackageJson),
  };

  const sections = SECTION_ORDER.map((id) => sectionsById[id]);
  const markdown = ["# Agent Context Pack", "", `Generated At: ${generatedAt}`, "", ...sections.map((section) => section.markdown)].join("\n\n");

  return {
    generatedAt,
    sections,
    markdown,
  };
}

async function readIfExists(filePath: string): Promise<string | undefined> {
  try {
    return await readFile(filePath, "utf8");
  } catch {
    return undefined;
  }
}

export async function buildContextPackFromRepository(repoRoot: string, generatedAt?: string): Promise<AgentContextPack> {
  const root = resolve(repoRoot);
  const readme = await readIfExists(resolve(root, "README.md"));
  const rootPackageJson = await readIfExists(resolve(root, "package.json"));
  const providerContractSource = await readIfExists(resolve(root, "packages/contracts/src/providers/provider.ts"));
  const providerDefinitions = [
    await readIfExists(resolve(root, "packages/core/src/providers/azure.ts")),
    await readIfExists(resolve(root, "packages/core/src/providers/cloudflare/cloudflare-provider.ts")),
  ].filter((value): value is string => typeof value === "string");

  const authSources = [
    await readIfExists(resolve(root, "apps/api/src/config.ts")),
    await readIfExists(resolve(root, "apps/api/src/auth.ts")),
  ].filter((value): value is string => typeof value === "string");

  return buildContextPackFromSources(
    {
      readme,
      rootPackageJson,
      providerContractSource,
      providerDefinitions,
      authSources,
    },
    generatedAt,
  );
}
