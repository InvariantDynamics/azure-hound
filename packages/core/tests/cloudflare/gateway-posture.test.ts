import { describe, expect, it } from "vitest";
import { evaluateCloudflareGatewayPosture } from "../../src/providers/cloudflare/posture/gateway-posture.js";

describe("CloudflareGatewayPosture", () => {
  const observedAt = "2026-05-09T02:05:00.000Z";

  it("creates findings for missing DNS and HTTP policies", () => {
    const findings = evaluateCloudflareGatewayPosture({
      accountId: "acct-1",
      zoneId: null,
      resourceExternalId: "acct-1",
      gatewayPolicies: [],
      observedAt,
    });

    expect(findings).toHaveLength(2);
    expect(findings.map((finding) => finding.findingKey)).toEqual([
      "cloudflare.gateway.missing-dns-policy",
      "cloudflare.gateway.missing-http-policy",
    ]);
    expect(findings[0].severity).toBe("High");
    expect(findings[1].severity).toBe("High");
  });

  it("creates finding for insecure network rules", () => {
    const findings = evaluateCloudflareGatewayPosture({
      accountId: "acct-1",
      zoneId: "zone-1",
      resourceExternalId: "zone-1",
      gatewayPolicies: [
        { id: "dns-1", type: "dns", enabled: true, action: "block" },
        { id: "http-1", type: "http", enabled: true, action: "block" },
        { id: "net-1", type: "network", enabled: true, action: "allow", name: "open-egress" },
      ],
      observedAt,
    });

    expect(findings).toHaveLength(1);
    expect(findings[0].findingKey).toBe("cloudflare.gateway.insecure-network-rule");
    expect(findings[0].severity).toBe("Critical");
    expect(findings[0].evidence[0].occurredAt).toBe(observedAt);
  });

  it("returns no findings when gateway posture is secure", () => {
    const findings = evaluateCloudflareGatewayPosture({
      accountId: "acct-1",
      zoneId: "zone-1",
      resourceExternalId: "zone-1",
      gatewayPolicies: [
        { id: "dns-1", type: "dns", enabled: true, action: "block" },
        { id: "http-1", type: "http", enabled: true, action: "block" },
        { id: "net-1", type: "network", enabled: true, action: "block" },
      ],
      observedAt,
    });

    expect(findings).toEqual([]);
  });
});
