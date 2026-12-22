import { describe, expect, it } from "vitest";
import {
  createMcpToolPolicy,
  createMcpToolPolicyFromEnvironment,
  enforceMcpToolPolicy,
  isMcpToolAllowed,
} from "../src/tool-policy.js";

describe("MCP tool policy", () => {
  it("allows safe defaults and denies destructive defaults", () => {
    const policy = createMcpToolPolicy();

    expect(isMcpToolAllowed(policy, "repo_context_get")).toBe(true);
    expect(isMcpToolAllowed(policy, "secret_read")).toBe(false);
    expect(() => enforceMcpToolPolicy(policy, "remediation_execute")).toThrow("Permission denied");
  });

  it("supports environment-specific policy overrides", () => {
    const policy = createMcpToolPolicyFromEnvironment({
      THREAT_HOUND_AGENT_ENV: "ci",
      THREAT_HOUND_MCP_ALLOWED_TOOLS: "repo_context_get,test_commands_get",
      THREAT_HOUND_MCP_DENIED_TOOLS: "provider_contracts_get",
    });

    expect(policy.environment).toBe("ci");
    expect(isMcpToolAllowed(policy, "repo_context_get")).toBe(true);
    expect(isMcpToolAllowed(policy, "test_commands_get")).toBe(true);
    expect(isMcpToolAllowed(policy, "provider_contracts_get")).toBe(false);
    expect(isMcpToolAllowed(policy, "data_schema_get")).toBe(false);
  });
});
