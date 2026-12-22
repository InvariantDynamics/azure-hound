export const DEFAULT_ALLOWED_MCP_TOOLS = [
  "repo_context_get",
  "provider_contracts_get",
  "data_schema_get",
  "test_commands_get",
  "portal_registry_get",
] as const;

export const DEFAULT_DENIED_MCP_TOOLS = ["secret_read", "pim_activate", "live_mail_search", "remediation_execute"] as const;

export type DefaultAllowedMcpToolName = (typeof DEFAULT_ALLOWED_MCP_TOOLS)[number];

export interface McpToolPolicy {
  readonly environment: string;
  readonly allowedTools: readonly string[];
  readonly deniedTools: readonly string[];
}

export interface McpToolPolicyOptions {
  readonly environment?: string;
  readonly allowedTools?: readonly string[];
  readonly deniedTools?: readonly string[];
}

export class ToolPolicyDeniedError extends Error {
  constructor(toolName: string) {
    super(`Permission denied: MCP tool '${toolName}' is not exposed by the active tool policy.`);
    this.name = "ToolPolicyDeniedError";
  }
}

function parseList(value: string | undefined): string[] | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return parsed.length > 0 ? parsed : undefined;
}

function unique(values: readonly string[]): readonly string[] {
  return Array.from(new Set(values));
}

export function createMcpToolPolicy(options: McpToolPolicyOptions = {}): McpToolPolicy {
  return {
    environment: options.environment ?? "default",
    allowedTools: unique(options.allowedTools ?? DEFAULT_ALLOWED_MCP_TOOLS),
    deniedTools: unique(options.deniedTools ?? DEFAULT_DENIED_MCP_TOOLS),
  };
}

export function createMcpToolPolicyFromEnvironment(env: NodeJS.ProcessEnv = process.env): McpToolPolicy {
  return createMcpToolPolicy({
    environment: env.THREAT_HOUND_AGENT_ENV ?? env.NODE_ENV ?? "default",
    allowedTools: parseList(env.THREAT_HOUND_MCP_ALLOWED_TOOLS),
    deniedTools: parseList(env.THREAT_HOUND_MCP_DENIED_TOOLS),
  });
}

export function isMcpToolAllowed(policy: McpToolPolicy, toolName: string): boolean {
  return policy.allowedTools.includes(toolName) && !policy.deniedTools.includes(toolName);
}

export function enforceMcpToolPolicy(policy: McpToolPolicy, toolName: string): void {
  if (!isMcpToolAllowed(policy, toolName)) {
    throw new ToolPolicyDeniedError(toolName);
  }
}
