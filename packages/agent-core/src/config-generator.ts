import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

export const AGENT_CONFIG_TARGETS = ["codex", "claude", "opencode", "kimi"] as const;

export type AgentConfigTarget = (typeof AGENT_CONFIG_TARGETS)[number];

export interface AgentManifestCommands {
  readonly build: string;
  readonly typecheck: string;
  readonly test: string;
}

export interface AgentManifestMcpConfig {
  readonly command: string;
  readonly args: readonly string[];
  readonly safeTools: readonly string[];
  readonly deniedTools: readonly string[];
}

export interface AgentManifestConfig {
  readonly projectName: string;
  readonly commands: AgentManifestCommands;
  readonly mcp: AgentManifestMcpConfig;
}

export interface GeneratedAgentConfig {
  readonly target: AgentConfigTarget;
  readonly path: string;
  readonly content: string;
}

export interface InstallAgentConfigOptions {
  readonly manifestPath?: string;
}

function extractScalar(source: string, key: string, fallback: string): string {
  return source.match(new RegExp(`^\\s*${key}:\\s*"?([^"\\n]+)"?\\s*$`, "m"))?.[1]?.trim() ?? fallback;
}

function getIndent(line: string): number {
  return line.length - line.trimStart().length;
}

function extractList(source: string, key: string): string[] {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `${key}:`);
  if (start === -1) {
    return [];
  }

  const baseIndent = getIndent(lines[start]);
  const values: string[] = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim().length === 0) {
      continue;
    }
    if (getIndent(line) <= baseIndent) {
      break;
    }
    const item = line.trim().match(/^-\s+"?([^"\n]+)"?$/)?.[1]?.trim();
    if (item) {
      values.push(item);
    }
  }

  return values;
}

function extractCommand(source: string, command: keyof AgentManifestCommands): string {
  return extractScalar(source, command, `npm run ${command}`);
}

function quoteToml(value: string): string {
  return JSON.stringify(value);
}

function tomlArray(values: readonly string[]): string {
  return `[${values.map(quoteToml).join(", ")}]`;
}

function renderSharedMarkdown(manifest: AgentManifestConfig): string {
  return [
    `Project: ${manifest.projectName}`,
    "",
    "Commands:",
    `- Build: ${manifest.commands.build}`,
    `- Typecheck: ${manifest.commands.typecheck}`,
    `- Test: ${manifest.commands.test}`,
    "",
    `MCP server command: ${manifest.mcp.command} ${manifest.mcp.args.join(" ")}`.trim(),
    `Allowed MCP tools: ${manifest.mcp.safeTools.join(", ")}`,
    `Denied MCP tools: ${manifest.mcp.deniedTools.join(", ")}`,
    "",
    "Do not read secrets, activate PIM, run live searches, or execute remediation unless an explicit approval gate exists.",
  ].join("\n");
}

function renderConfig(target: AgentConfigTarget, manifest: AgentManifestConfig): string {
  if (target === "codex") {
    return [
      `[project]`,
      `name = ${quoteToml(manifest.projectName)}`,
      "",
      `[mcp_servers.threat_hound]`,
      `command = ${quoteToml(manifest.mcp.command)}`,
      `args = ${tomlArray(manifest.mcp.args)}`,
      `allowed_tools = ${tomlArray(manifest.mcp.safeTools)}`,
      `denied_tools = ${tomlArray(manifest.mcp.deniedTools)}`,
      "",
      `[commands]`,
      `build = ${quoteToml(manifest.commands.build)}`,
      `typecheck = ${quoteToml(manifest.commands.typecheck)}`,
      `test = ${quoteToml(manifest.commands.test)}`,
    ].join("\n");
  }

  if (target === "claude") {
    return [`# ${manifest.projectName} Agent Instructions`, "", renderSharedMarkdown(manifest)].join("\n");
  }

  if (target === "opencode") {
    return ["# OpenCode Configuration", "", renderSharedMarkdown(manifest)].join("\n");
  }

  return ["# Kimi Configuration", "", renderSharedMarkdown(manifest)].join("\n");
}

function outputPath(repoRoot: string, target: AgentConfigTarget): string {
  if (target === "codex") {
    return resolve(repoRoot, ".codex/config.toml");
  }
  if (target === "claude") {
    return resolve(repoRoot, "CLAUDE.md");
  }
  if (target === "opencode") {
    return resolve(repoRoot, ".opencode/agent.md");
  }

  return resolve(repoRoot, ".kimi/config.md");
}

export function isAgentConfigTarget(value: string | undefined): value is AgentConfigTarget {
  return AGENT_CONFIG_TARGETS.some((target) => target === value);
}

export async function loadAgentManifestConfig(repoRoot: string, manifestPath = resolve(repoRoot, ".agent/agent.manifest.yml")): Promise<AgentManifestConfig> {
  const source = await readFile(manifestPath, "utf8");
  const mcpModule = extractScalar(source, "module", "dist/agent-core/src/mcp-server.js");

  return {
    projectName: extractScalar(source, "name", "threat-hound"),
    commands: {
      build: extractCommand(source, "build"),
      typecheck: extractCommand(source, "typecheck"),
      test: extractCommand(source, "test"),
    },
    mcp: {
      command: "node",
      args: [mcpModule],
      safeTools: extractList(source, "safeTools"),
      deniedTools: extractList(source, "deniedTools"),
    },
  };
}

export async function generateAgentConfig(
  repoRoot: string,
  target: AgentConfigTarget,
  options: InstallAgentConfigOptions = {},
): Promise<GeneratedAgentConfig> {
  const manifest = await loadAgentManifestConfig(repoRoot, options.manifestPath);
  return {
    target,
    path: outputPath(repoRoot, target),
    content: renderConfig(target, manifest),
  };
}

export async function installAgentConfig(
  repoRoot: string,
  target: AgentConfigTarget,
  options: InstallAgentConfigOptions = {},
): Promise<GeneratedAgentConfig> {
  const generated = await generateAgentConfig(repoRoot, target, options);
  await mkdir(dirname(generated.path), { recursive: true });
  await writeFile(generated.path, generated.content, "utf8");
  return generated;
}
