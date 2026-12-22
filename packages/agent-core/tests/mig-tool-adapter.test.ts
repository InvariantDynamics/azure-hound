import { describe, expect, it } from "vitest";
import { createInMemoryMigClient } from "@threat-hound/mig-client";
import { registerMigToolManifest } from "../src/mig-tool-adapter.js";
import { ToolGateway } from "../src/tool-gateway.js";

describe("MIG ToolGateway adapter", () => {
  it("routes mig tools through MigClient policy enforcement", async () => {
    const migClient = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z") });
    const instance = await migClient.startInstance({ caseId: "case-1", profileId: "enterprise-sensitive", sources: ["proofpoint"] });
    const gateway = new ToolGateway({ now: () => 1 });
    registerMigToolManifest(gateway, migClient, instance.toolManifest);

    const blocked = await gateway.invoke({
      caseId: "case-1",
      toolId: "mig.search_proofpoint_message_verdicts",
      requestedBy: "agent:proofpoint",
      input: { query: { maxResults: 10 }, migInstanceId: instance.id, reason: "", exposureLevel: 1 },
      approved: false,
      principal: { roles: [], activePimRoles: [] },
    });
    const allowed = await gateway.invoke({
      caseId: "case-1",
      toolId: "mig.search_proofpoint_message_verdicts",
      requestedBy: "agent:proofpoint",
      input: { query: { maxResults: 10 }, migInstanceId: instance.id, reason: "Review message verdict", exposureLevel: 1 },
      approved: false,
      principal: { roles: [], activePimRoles: [] },
    });

    expect(blocked.status).toBe("failed");
    expect(blocked.error).toContain("reason code");
    expect(allowed.status).toBe("succeeded");
    expect(allowed.output?.evidenceIds).toEqual(["E-001"]);
    expect(allowed.evidenceIds).toEqual(["E-001"]);
  });

  it("requires caller-provided MIG metadata", async () => {
    const migClient = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z") });
    const instance = await migClient.startInstance({ caseId: "case-1", profileId: "enterprise-sensitive", sources: ["proofpoint"] });
    const gateway = new ToolGateway({ now: () => 1 });
    registerMigToolManifest(gateway, migClient, instance.toolManifest);

    const baseRequest = {
      caseId: "case-1",
      toolId: "mig.search_proofpoint_message_verdicts",
      requestedBy: "agent:proofpoint",
      approved: false,
      principal: { roles: [], activePimRoles: [] },
    };

    const missingMigInstance = await gateway.invoke({
      ...baseRequest,
      input: { query: { maxResults: 10 }, reason: "Review message verdict", exposureLevel: 1 },
    });
    const missingReason = await gateway.invoke({
      ...baseRequest,
      input: { query: { maxResults: 10 }, migInstanceId: instance.id, exposureLevel: 1 },
    });
    const missingExposure = await gateway.invoke({
      ...baseRequest,
      input: { query: { maxResults: 10 }, migInstanceId: instance.id, reason: "Review message verdict" },
    });

    expect(missingMigInstance.status).toBe("failed");
    expect(missingMigInstance.error).toContain("migInstanceId");
    expect(missingReason.status).toBe("failed");
    expect(missingReason.error).toContain("reason");
    expect(missingExposure.status).toBe("failed");
    expect(missingExposure.error).toContain("exposureLevel");
  });
});
