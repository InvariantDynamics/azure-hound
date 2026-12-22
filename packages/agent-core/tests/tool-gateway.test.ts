import { describe, expect, it, vi } from "vitest";
import { ToolGateway, generatePimActivationJustification } from "../src/tool-gateway.js";
import type { ToolDefinition } from "@threat-hound/contracts";

function makeTool(overrides: Partial<ToolDefinition> = {}): ToolDefinition {
  return {
    id: "defender.email.search",
    name: "Defender email search",
    category: "defender",
    description: "Search Defender email events",
    permission: {
      requiredRoles: ["Security Reader"],
      requiredPimRoles: [],
      requiresApproval: false,
      destructive: false,
    },
    capturesEvidence: true,
    ...overrides,
  };
}

const baseRequest = {
  caseId: "case-1",
  toolId: "defender.email.search",
  requestedBy: "agent:intake",
  input: { sender: "evil@example.com" },
  approved: false,
  principal: {
    roles: ["Security Reader"],
    activePimRoles: [],
  },
};

describe("ToolGateway", () => {
  it("registers tools, invokes handlers, captures evidence, and audits", async () => {
    const evidenceCapture = vi.fn(async () => ["ev-1"]);
    const gateway = new ToolGateway({ now: () => 1_776_000_000_000, evidenceCapture });
    gateway.registerTool(makeTool(), async () => ({ output: { count: 1 }, evidence: { rows: [{ id: "msg-1" }] } }));

    const result = await gateway.invoke(baseRequest);

    expect(gateway.listTools()).toHaveLength(1);
    expect(result.status).toBe("succeeded");
    expect(result.evidenceIds).toEqual(["ev-1"]);
    expect(evidenceCapture).toHaveBeenCalledWith({
      caseId: "case-1",
      toolId: "defender.email.search",
      requestedBy: "agent:intake",
      output: { rows: [{ id: "msg-1" }] },
    });
    expect(gateway.getAuditEntries()[0].status).toBe("succeeded");
  });

  it("blocks missing roles and records audit entries", async () => {
    const gateway = new ToolGateway({ now: () => 1 });
    gateway.registerTool(makeTool(), async () => ({ output: {} }));

    const result = await gateway.invoke({
      ...baseRequest,
      principal: { roles: [], activePimRoles: [] },
    });

    expect(result.status).toBe("blocked");
    expect(result.error).toContain("Missing required roles");
    expect(gateway.getAuditEntries()[0].status).toBe("blocked");
  });

  it("enforces rate limits and query budget", async () => {
    const gateway = new ToolGateway({ now: () => 1, queryBudget: 1 });
    gateway.registerTool(makeTool({ rateLimit: { maxInvocations: 1, windowMs: 60_000 } }), async () => ({ output: {} }));

    const first = await gateway.invoke(baseRequest);
    const second = await gateway.invoke(baseRequest);

    expect(first.status).toBe("succeeded");
    expect(second.status).toBe("blocked");
    expect(second.error).toContain("Rate limit exceeded");
  });

  it("blocks tools when required PIM roles are inactive and succeeds after activation", async () => {
    const tool = makeTool({
      permission: {
        requiredRoles: ["Security Reader"],
        requiredPimRoles: ["Security Administrator"],
        requiresApproval: false,
        destructive: false,
      },
    });
    const gateway = new ToolGateway({ now: () => 1 });
    gateway.registerTool(tool, async () => ({ output: { ok: true } }));

    const blocked = await gateway.invoke(baseRequest);
    const allowed = await gateway.invoke({
      ...baseRequest,
      principal: { roles: ["Security Reader"], activePimRoles: ["Security Administrator"] },
    });

    expect(generatePimActivationJustification(tool, baseRequest)).toContain("Security Administrator");
    expect(blocked.status).toBe("blocked");
    expect(blocked.error).toContain("Activate PIM roles");
    expect(allowed.status).toBe("succeeded");
  });

  it("blocks destructive tools without approval", async () => {
    const gateway = new ToolGateway({ now: () => 1 });
    gateway.registerTool(
      makeTool({
        permission: {
          requiredRoles: ["Security Reader"],
          requiredPimRoles: [],
          requiresApproval: true,
          destructive: true,
        },
      }),
      async () => ({ output: {} }),
    );

    const result = await gateway.invoke(baseRequest);

    expect(result.status).toBe("blocked");
    expect(result.error).toContain("Approval required");
  });
});
