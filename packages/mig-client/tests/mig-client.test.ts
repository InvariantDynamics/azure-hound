import { describe, expect, it } from "vitest";
import { createInMemoryMigClient, parseMigTtlSeconds } from "../src/index.js";

describe("MIG client", () => {
  it("lists default MIG profiles", () => {
    const client = createInMemoryMigClient();

    expect(client.listProfiles().map((profile) => profile.id)).toEqual([
      "public-osint",
      "standard-enterprise",
      "enterprise-sensitive",
      "local-only",
    ]);
  });

  it("starts a case-scoped MIG instance with a bounded tool manifest", async () => {
    const client = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z") });

    const instance = await client.startInstance({
      caseId: "IR-1234",
      profileId: "standard-enterprise",
      sources: ["defender", "proofpoint", "okta", "cloudflare"],
      ttlSeconds: 3600,
      requestedBy: "analyst@example.com",
    });

    expect(instance.id).toMatch(/^mig-ir-1234-/);
    expect(instance.status).toBe("running");
    expect(instance.toolManifest.tools.map((tool) => tool.name)).toContain("mig.search_proofpoint_message_verdicts");
    expect(instance.toolManifest.tools.map((tool) => tool.name)).toContain("mig.search_okta_system_log");
    expect(instance.toolManifest.tools).toContainEqual({
      name: "mig.read_raw_email_body",
      allowed: false,
      reason: "Raw body access requires human approval",
    });
    expect(instance.toolManifest.tools).toContainEqual({
      name: "mig.okta_admin_mutation",
      allowed: false,
      reason: "Okta admin mutations require explicit human approval outside the default MIG manifest",
    });
  });

  it("rejects sources outside the selected profile allowlist", async () => {
    const client = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z") });

    await expect(
      client.startInstance({ caseId: "IR-1234", profileId: "public-osint", sources: ["proofpoint"] }),
    ).rejects.toThrow("not allowed by profile public-osint");
  });

  it("persists default-compatible lifecycle state when storage is configured", async () => {
    const storagePath = `/tmp/threat-hound-mig-client-test-${process.pid}.json`;
    const first = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z"), storagePath });
    await first.startInstance({ caseId: "IR-PERSIST", profileId: "standard-enterprise", sources: ["proofpoint"] });

    const second = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:01.000Z"), storagePath });
    const instance = await second.getInstanceByCase("IR-PERSIST");

    expect(instance?.profileId).toBe("standard-enterprise");
    expect(instance?.sources).toEqual(["proofpoint"]);
  });

  it("invokes allowed bounded tools and returns evidence IDs", async () => {
    const client = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z") });
    const instance = await client.startInstance({ caseId: "case-1", profileId: "standard-enterprise", sources: ["defender"] });

    const response = await client.invokeTool({
      caseId: "case-1",
      migInstanceId: instance.id,
      tool: "mig.search_email_events",
      query: { sender: "evil@example.com", maxResults: 20 },
      reason: "Determine delivery scope for suspicious sender",
      actorAgent: "agent:defender-hunter",
      requestedBy: "analyst@example.com",
      exposureLevel: 1,
    });

    expect(response.evidenceIds).toEqual(["E-001"]);
    expect(response.summary).toContain("mig.search_email_events");
    expect(response.counts.delivered).toBe(14);
  });

  it("rejects exposure escalation and invalid TTL strings", async () => {
    const client = createInMemoryMigClient({ now: () => new Date("2026-01-01T00:00:00.000Z") });
    const instance = await client.startInstance({ caseId: "case-2", profileId: "standard-enterprise", sources: ["cloudflare"] });

    await expect(
      client.invokeTool({
        caseId: "case-2",
        migInstanceId: instance.id,
        tool: "mig.search_cloudflare_gateway_activity",
        query: { maxResults: 10 },
        reason: "Review bounded gateway activity",
        actorAgent: "agent:cloudflare",
        requestedBy: "analyst@example.com",
        exposureLevel: 4,
      }),
    ).rejects.toThrow("exceeds allowed level");
    expect(parseMigTtlSeconds("4h")).toBe(14_400);
    expect(parseMigTtlSeconds("bad")).toBeNull();
  });
});
