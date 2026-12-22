import { describe, expect, it } from "vitest";

import type {
  ProviderAuthProfileDefinition,
  ProviderCollectorDefinition,
  ProviderDefinition,
  ProviderId,
  ProviderPostureCheckDefinition,
  ProviderResource,
} from "./provider.js";

type Expect<T extends true> = T;
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

describe("provider contracts", () => {
  it("accepts all provider ids", () => {
    const providerIds = [
      "azure",
      "cloudflare",
      "microsoft-security",
      "okta",
      "proofpoint",
      "crowdstrike",
      "zscaler",
    ] as const satisfies readonly ProviderId[];

    type ProviderIdIsExact = Expect<Equal<ProviderId, (typeof providerIds)[number]>>;
    const providerIdIsExact: ProviderIdIsExact = true;

    expect(providerIdIsExact).toBe(true);
    expect(providerIds).toHaveLength(7);
  });

  it("accepts provider resource assignments", () => {
    const resource = {
      provider: "azure",
      externalId: "resource-123",
      tenantId: "tenant-123",
      accountId: "account-123",
      subscriptionId: "subscription-123",
      zoneId: null,
      resourceGroup: "rg-security",
      type: "microsoft.compute/virtualmachines",
      name: "vm-01",
      region: "eastus",
      tags: {
        env: "prod",
      },
      raw: {
        source: "inventory",
      },
    } satisfies ProviderResource;

    expect(resource.provider).toBe("azure");
    expect(resource.tags.env).toBe("prod");
  });

  it("accepts provider definition assignments", () => {
    const authProfile = {
      id: "workload-identity",
      displayName: "Workload identity",
      description: "Non-interactive access for collectors",
      metadata: {
        kind: "service-principal",
      },
    } satisfies ProviderAuthProfileDefinition;

    const collector = {
      id: "subscriptions",
      displayName: "Subscriptions",
      resourceTypes: ["subscription"],
      description: "Collect subscription inventory",
      metadata: {
        scope: "tenant",
      },
    } satisfies ProviderCollectorDefinition;

    const postureCheck = {
      id: "public-storage",
      displayName: "Public storage exposure",
      description: "Detect storage resources exposed to the public internet",
      severity: "High",
      metadata: {
        category: "exposure",
      },
    } satisfies ProviderPostureCheckDefinition;

    const provider = {
      id: "azure",
      displayName: "Microsoft Azure",
      domains: ["management.azure.com", "login.microsoftonline.com"],
      authProfiles: [authProfile],
      collectors: [collector],
      postureChecks: [postureCheck],
      portalKeys: ["portal.azure.com"],
      supportsInventory: true,
      supportsEvents: true,
      supportsRemediation: false,
    } satisfies ProviderDefinition;

    type ProviderDefinitionKeys = Expect<
      Equal<
        keyof ProviderDefinition,
        | "id"
        | "displayName"
        | "domains"
        | "authProfiles"
        | "collectors"
        | "postureChecks"
        | "portalKeys"
        | "supportsInventory"
        | "supportsEvents"
        | "supportsRemediation"
      >
    >;
    const providerDefinitionKeys: ProviderDefinitionKeys = true;

    expect(providerDefinitionKeys).toBe(true);
    expect(provider.displayName).toBe("Microsoft Azure");
    expect(provider.domains).toContain("management.azure.com");
    expect(provider.collectors[0].resourceTypes).toEqual(["subscription"]);
    expect(provider.postureChecks[0].severity).toBe("High");
  });
});
