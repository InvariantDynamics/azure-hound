import { describe, expect, it } from "vitest";
import type { CloudflareWafRule } from "@threat-hound/contracts";
import {
  evaluateCloudflareWafPosture,
  type CloudflareWafRuleSet,
} from "../../src/providers/cloudflare/posture/waf-posture.js";

describe("CloudflareWafPosture", () => {
  const observedAt = "2026-05-09T03:00:00.000Z";
  const baseInput = {
    accountId: "acct-1",
    zoneId: "zone-1",
    zoneName: "example.com",
    resourceExternalId: "zone-1",
    observedAt,
  };

  function makeRule(overrides: Partial<CloudflareWafRule> = {}): CloudflareWafRule {
    return {
      id: "rule-1",
      zoneId: "zone-1",
      name: "Block suspicious traffic",
      action: "block",
      enabled: true,
      priority: 1,
      raw: {},
      ...overrides,
    };
  }

  function makeRuleSet(overrides: Partial<CloudflareWafRuleSet> = {}): CloudflareWafRuleSet {
    return {
      id: "ruleset-1",
      name: "Cloudflare Managed Rules",
      version: "2026-05-01",
      latestVersion: "2026-05-01",
      ...overrides,
    };
  }

  it("creates a Critical finding when WAF is disabled", () => {
    const findings = evaluateCloudflareWafPosture({
      ...baseInput,
      wafEnabled: false,
      customRules: [makeRule()],
      ruleSets: [makeRuleSet()],
      defaultAction: "block",
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.waf.disabled-zone");
    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("Critical");
    expect(finding?.status).toBe("open");
    expect(finding?.provider).toBe("cloudflare");
    expect(finding?.resourceExternalId).toBe("zone-1");
    expect(finding?.evidence[0]?.source).toBe("cloudflare-waf-posture");
    expect(finding?.evidence[0]?.occurredAt).toBe(observedAt);
  });

  it("creates a High finding when enabled custom WAF rules are missing", () => {
    const findings = evaluateCloudflareWafPosture({
      ...baseInput,
      wafEnabled: true,
      customRules: [],
      ruleSets: [makeRuleSet()],
      defaultAction: "block",
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.waf.missing-custom-rules");
    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("High");
    expect(finding?.status).toBe("open");
    expect(finding?.evidence[0]?.resourceExternalId).toBe("zone-1");
  });

  it("creates a Medium finding when rulesets are outdated", () => {
    const findings = evaluateCloudflareWafPosture({
      ...baseInput,
      wafEnabled: true,
      customRules: [makeRule()],
      ruleSets: [makeRuleSet({ version: "2026-04-01", latestVersion: "2026-05-01" })],
      defaultAction: "block",
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.waf.outdated-rulesets");
    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("Medium");
    expect(finding?.status).toBe("open");
    expect(finding?.evidence[0]?.eventType).toBe("cloudflare.waf.outdated-rulesets");
  });

  it("creates a High finding when the default WAF action is insecure", () => {
    const findings = evaluateCloudflareWafPosture({
      ...baseInput,
      wafEnabled: true,
      customRules: [makeRule()],
      ruleSets: [makeRuleSet()],
      defaultAction: "allow",
    });

    const finding = findings.find((entry) => entry.findingKey === "cloudflare.waf.insecure-default-action");
    expect(finding).toBeDefined();
    expect(finding?.severity).toBe("High");
    expect(finding?.status).toBe("open");
    expect(finding?.evidence[0]?.severity).toBe("High");
  });

  it("returns no findings for secure WAF posture", () => {
    const findings = evaluateCloudflareWafPosture({
      ...baseInput,
      wafEnabled: true,
      customRules: [makeRule()],
      ruleSets: [makeRuleSet()],
      defaultAction: "block",
    });

    expect(findings).toEqual([]);
  });
});
