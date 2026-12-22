import { describe, expect, it } from "vitest";
import type { ToolCategory, ToolDefinition, ToolInvocationRequest } from "./tools.js";

describe("tool gateway contracts", () => {
  it("defines supported tool categories", () => {
    const categories: readonly ToolCategory[] = ["defender", "proofpoint", "okta", "cloudflare", "osint", "azure", "entra"];

    expect(categories).toContain("defender");
    expect(categories).toContain("entra");
    expect(categories).toContain("okta");
  });

  it("supports tool definitions and invocation requests", () => {
    const definition: ToolDefinition = {
      id: "defender.email.search",
      name: "Defender email search",
      category: "defender",
      description: "Search Defender email events",
      permission: {
        requiredRoles: ["Security Reader"],
        requiredPimRoles: ["Security Administrator"],
        requiresApproval: false,
        destructive: false,
      },
      rateLimit: { maxInvocations: 5, windowMs: 60_000 },
      capturesEvidence: true,
    };
    const request: ToolInvocationRequest = {
      caseId: "case-1",
      toolId: definition.id,
      requestedBy: "agent:intake",
      input: { sender: "evil@example.com" },
      approved: false,
    };

    expect(definition.permission.requiredRoles).toEqual(["Security Reader"]);
    expect(request.toolId).toBe("defender.email.search");
  });
});
