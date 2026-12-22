import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildContextPackFromRepository, type ContextPackSection } from "../context-pack.js";
import {
  DEFAULT_DENIED_MCP_TOOLS,
  createMcpToolPolicy,
  enforceMcpToolPolicy,
  isMcpToolAllowed,
  type DefaultAllowedMcpToolName,
  type McpToolPolicy,
} from "../tool-policy.js";

export type SafeMcpToolName = DefaultAllowedMcpToolName;

export interface McpToolDefinition {
  readonly name: SafeMcpToolName;
  readonly description: string;
  readonly inputSchema: {
    readonly type: "object";
    readonly properties: Readonly<Record<string, unknown>>;
    readonly additionalProperties: boolean;
  };
}

export interface SafeMcpToolCall {
  readonly name: string;
  readonly arguments?: unknown;
}

export interface SafeMcpToolResult {
  readonly content: readonly [{ readonly type: "text"; readonly text: string }];
}

export const DENIED_MCP_TOOL_NAMES = DEFAULT_DENIED_MCP_TOOLS;

export const SAFE_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: "repo_context_get",
    description: "Return generated repository context, optionally limited to one context section.",
    inputSchema: {
      type: "object",
      properties: {
        section: {
          type: "string",
          enum: ["architecture", "commands", "provider-contracts", "auth", "testing"],
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "provider_contracts_get",
    description: "Return provider-neutral contract IDs and provider capability summaries.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "data_schema_get",
    description: "Return a read-only summary of data migrations and created tables.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "test_commands_get",
    description: "Return test and quality-gate commands from repository metadata.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "portal_registry_get",
    description: "Return seeded portal registry entries without opening portals or calling vendors.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
];

function isMissingPath(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { readonly code?: unknown }).code === "ENOENT";
}

function getSection(packSections: readonly ContextPackSection[], sectionId: ContextPackSection["id"]): string {
  return packSections.find((section) => section.id === sectionId)?.markdown ?? `## ${sectionId}\n\nNo section metadata found.`;
}

function getRequestedSection(argumentsValue: unknown): ContextPackSection["id"] | undefined {
  if (typeof argumentsValue !== "object" || argumentsValue === null || !("section" in argumentsValue)) {
    return undefined;
  }

  const section = (argumentsValue as { readonly section?: unknown }).section;
  if (
    section === "architecture" ||
    section === "commands" ||
    section === "provider-contracts" ||
    section === "auth" ||
    section === "testing"
  ) {
    return section;
  }

  throw new Error("Invalid repo_context_get section. Supported sections: architecture, commands, provider-contracts, auth, testing.");
}

async function readTextIfExists(filePath: string): Promise<string | undefined> {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (isMissingPath(error)) {
      return undefined;
    }

    throw error;
  }
}

async function buildDataSchemaSummary(repoRoot: string): Promise<string> {
  const migrationDirectory = resolve(repoRoot, "packages/data/migrations");
  let migrationFiles: string[];
  try {
    migrationFiles = (await readdir(migrationDirectory)).filter((name) => name.endsWith(".sql")).sort((a, b) => a.localeCompare(b));
  } catch (error) {
    if (isMissingPath(error)) {
      migrationFiles = [];
    } else {
      throw error;
    }
  }

  const tables = new Set<string>();
  for (const migrationFile of migrationFiles) {
    const sql = await readTextIfExists(resolve(migrationDirectory, migrationFile));
    for (const match of sql?.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z_][a-zA-Z0-9_.]*)/gi) ?? []) {
      tables.add(match[1]);
    }
  }

  const lines = ["## Data Schema", "", "### Migrations"];
  lines.push(...(migrationFiles.length > 0 ? migrationFiles.map((name) => `- \`${name}\``) : ["No migration files found."]));
  lines.push("", "### Tables");
  lines.push(...(tables.size > 0 ? Array.from(tables).sort((a, b) => a.localeCompare(b)).map((table) => `- \`${table}\``) : ["No table metadata found."]));

  return lines.join("\n");
}

async function buildPortalRegistrySummary(repoRoot: string): Promise<string> {
  const seedSource = await readTextIfExists(resolve(repoRoot, "packages/data/src/seed.ts"));
  if (!seedSource) {
    return "## Portal Registry\n\nNo portal registry seed metadata found.";
  }

  const entryBlocks = Array.from(seedSource.matchAll(/\{\s*id:\s*"portal-seed-[\s\S]*?\}/g)).map((match) => match[0]);
  const entries = entryBlocks
    .map((block) => {
      const key = block.match(/key:\s*"([^"]+)"/)?.[1];
      const title = block.match(/title:\s*"([^"]+)"/)?.[1];
      const provider = block.match(/provider:\s*"([^"]+)"/)?.[1];
      const urlTemplate = block.match(/urlTemplate:\s*"([^"]+)"/)?.[1];
      return key && title && provider && urlTemplate ? `- \`${key}\` (${provider}): ${title} -> ${urlTemplate}` : undefined;
    })
    .filter((entry): entry is string => typeof entry === "string")
    .sort((a, b) => a.localeCompare(b));

  return ["## Portal Registry", "", ...(entries.length > 0 ? entries : ["No portal registry seed metadata found."])].join("\n");
}

function textResult(text: string): SafeMcpToolResult {
  return { content: [{ type: "text", text }] };
}

export function listSafeMcpTools(policy: McpToolPolicy = createMcpToolPolicy()): readonly McpToolDefinition[] {
  return SAFE_MCP_TOOLS.filter((tool) => isMcpToolAllowed(policy, tool.name));
}

export async function callSafeMcpTool(
  repoRoot: string,
  call: SafeMcpToolCall,
  policy: McpToolPolicy = createMcpToolPolicy(),
): Promise<SafeMcpToolResult> {
  enforceMcpToolPolicy(policy, call.name);

  if (call.name === "data_schema_get") {
    return textResult(await buildDataSchemaSummary(repoRoot));
  }

  if (call.name === "portal_registry_get") {
    return textResult(await buildPortalRegistrySummary(repoRoot));
  }

  const contextPack = await buildContextPackFromRepository(repoRoot);
  if (call.name === "repo_context_get") {
    const section = getRequestedSection(call.arguments);
    return textResult(section ? getSection(contextPack.sections, section) : contextPack.markdown);
  }

  if (call.name === "provider_contracts_get") {
    return textResult(getSection(contextPack.sections, "provider-contracts"));
  }

  if (call.name === "test_commands_get") {
    return textResult(getSection(contextPack.sections, "testing"));
  }

  return textResult(`Tool ${call.name} is allowed by policy but has no implementation.`);
}
