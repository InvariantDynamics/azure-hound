import { describe, expect, it } from "vitest";
import { buildSecurityRemediationItem } from "../src/security-remediation.js";
import type { SecurityFinding } from "@threat-hound/contracts";

function finding(overrides: Partial<SecurityFinding>): SecurityFinding {
  return {
    id: "finding-1",
    subscriptionId: "sub-1",
    resourceId: "/subscriptions/sub-1/resourceGroups/rg-one/providers/Microsoft.Storage/storageAccounts/storeone",
    resourceGroup: "rg-one",
    resourceName: "storeone",
    category: "PublicAccess",
    source: "ConfigAudit",
    severity: "High",
    status: "Exposed",
    title: "Public network access enabled for storeone",
    description: null,
    recommendation: null,
    metadata: {
      type: "microsoft.storage/storageaccounts",
    },
    observedAt: "2026-03-14T00:00:00.000Z",
    ...overrides,
  };
}

describe("buildSecurityRemediationItem", () => {
  it("builds a ready remediation for storage public network access", () => {
    const item = buildSecurityRemediationItem(finding({}));

    expect(item.disposition).toBe("Ready");
    expect(item.priority).toBe("High");
    expect(item.resourceType).toBe("microsoft.storage/storageaccounts");
    expect(item.azCliSteps.join("\n")).toContain("--public-network-access Disabled");
  });

  it("builds a ready remediation for nsg exposure", () => {
    const item = buildSecurityRemediationItem(
      finding({
        resourceId:
          "/subscriptions/sub-1/resourceGroups/rg-one/providers/Microsoft.Network/networkSecurityGroups/nsg-one",
        resourceName: "nsg-one",
        category: "NetworkExposure",
        severity: "Medium",
        title: "NSG allows internet ingress: AllowSSH",
        metadata: {
          ruleName: "AllowSSH",
        },
      }),
    );

    expect(item.disposition).toBe("Ready");
    expect(item.priority).toBe("Medium");
    expect(item.azCliSteps.join("\n")).toContain("az network nsg rule update");
  });

  it("flags alert findings for research", () => {
    const item = buildSecurityRemediationItem(
      finding({
        id: "alert-1",
        resourceId: null,
        resourceGroup: null,
        resourceName: null,
        category: "Alert",
        severity: "Informational",
        title: "Suspicious sign-in activity",
        metadata: {},
      }),
    );

    expect(item.disposition).toBe("ResearchRequired");
    expect(item.priority).toBe("High");
  });
});
