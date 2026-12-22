import { describe, expect, it } from "vitest";
import {
  evaluateCloudflareAccessPosture,
  type CloudflareAccessPolicy,
} from "../../src/providers/cloudflare/posture/access-posture.js";

describe("CloudflareAccessPosture", () => {
  const observedAt = "2026-05-09T02:00:00.000Z";

  it("creates finding when access policy coverage is missing", () => {
    const findings = evaluateCloudflareAccessPosture({
      accountId: "acct-1",
      zoneId: null,
      resourceExternalId: "acct-1",
      accessApps: [],
      accessPolicies: [],
      observedAt,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0].findingKey).toBe("cloudflare.access.missing-policy");
    expect(findings[0].severity).toBe("High");
    expect(findings[0].status).toBe("open");
  });

  it("creates finding when bypass rule exists", () => {
    const policies: CloudflareAccessPolicy[] = [
      {
        id: "policy-bypass",
        decision: "bypass",
        appId: "app-1",
        name: "Temporary bypass",
      },
    ];

    const findings = evaluateCloudflareAccessPosture({
      accountId: "acct-1",
      zoneId: "zone-1",
      resourceExternalId: "zone-1",
      accessApps: [
        {
          id: "app-1",
          accountId: "acct-1",
          zoneId: "zone-1",
          name: "Dashboard",
          domain: "dash.example.com",
          type: "self_hosted",
          sessionDuration: "8h",
          allowedIdps: ["idp-1"],
          raw: {},
        },
      ],
      accessPolicies: policies,
      observedAt,
    });

    const bypassFinding = findings.find((finding) => finding.findingKey === "cloudflare.access.bypass-rule");
    expect(bypassFinding).toBeDefined();
    expect(bypassFinding?.severity).toBe("Critical");
  });

  it("creates finding when session settings are insecure", () => {
    const findings = evaluateCloudflareAccessPosture({
      accountId: "acct-1",
      zoneId: "zone-1",
      resourceExternalId: "zone-1",
      accessApps: [
        {
          id: "app-1",
          accountId: "acct-1",
          zoneId: "zone-1",
          name: "Admin",
          domain: "admin.example.com",
          type: "self_hosted",
          sessionDuration: "72h",
          allowedIdps: ["idp-1"],
          raw: {},
        },
      ],
      accessPolicies: [{ id: "policy-allow", decision: "allow" }],
      observedAt,
    });

    const insecureSessionFinding = findings.find(
      (finding) => finding.findingKey === "cloudflare.access.insecure-session-settings",
    );
    expect(insecureSessionFinding).toBeDefined();
    expect(insecureSessionFinding?.severity).toBe("Medium");
    expect(insecureSessionFinding?.evidence[0].occurredAt).toBe(observedAt);
  });

  it("returns no findings when posture is secure", () => {
    const findings = evaluateCloudflareAccessPosture({
      accountId: "acct-1",
      zoneId: "zone-1",
      resourceExternalId: "zone-1",
      accessApps: [
        {
          id: "app-1",
          accountId: "acct-1",
          zoneId: "zone-1",
          name: "Admin",
          domain: "admin.example.com",
          type: "self_hosted",
          sessionDuration: "8h",
          allowedIdps: ["idp-1"],
          raw: {},
        },
      ],
      accessPolicies: [{ id: "policy-allow", decision: "allow" }],
      observedAt,
    });

    expect(findings).toEqual([]);
  });
});
