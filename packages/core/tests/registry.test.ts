import { describe, expect, it } from "vitest";
import type { ProviderDefinition } from "@threat-hound/contracts";
import { createProviderRegistry, createDefaultProviderRegistry } from "../src/providers/registry.js";
import { azureProviderDefinition } from "../src/providers/azure.js";
import { cloudflareProviderDefinition } from "../src/providers/cloudflare/cloudflare-provider.js";
import { oktaProviderDefinition } from "../src/providers/okta.js";

function makeAzureProvider(): ProviderDefinition {
  return {
    id: "azure",
    displayName: "Microsoft Azure",
    domains: ["management.azure.com"],
    authProfiles: [],
    collectors: [],
    postureChecks: [],
    portalKeys: ["portal.azure.com"],
    supportsInventory: true,
    supportsEvents: true,
    supportsRemediation: false,
  };
}

function makeCloudflareProvider(): ProviderDefinition {
  return {
    id: "cloudflare",
    displayName: "Cloudflare",
    domains: ["api.cloudflare.com"],
    authProfiles: [],
    collectors: [],
    postureChecks: [],
    portalKeys: ["dash.cloudflare.com"],
    supportsInventory: true,
    supportsEvents: false,
    supportsRemediation: false,
  };
}

describe("ProviderRegistry", () => {
  describe("registerProvider", () => {
    it("registers a provider successfully", () => {
      const registry = createProviderRegistry();
      const result = registry.registerProvider(makeAzureProvider());

      expect(result.success).toBe(true);
      expect(registry.hasProvider("azure")).toBe(true);
    });

    it("rejects duplicate registrations", () => {
      const registry = createProviderRegistry();
      registry.registerProvider(makeAzureProvider());

      const result = registry.registerProvider(makeAzureProvider());

      expect(result.success).toBe(false);
      expect(result.success === false && result.error).toContain("already registered");
    });

    it("rejects registration after freeze", () => {
      const registry = createProviderRegistry();
      registry.registerProvider(makeAzureProvider());
      registry.freeze();

      const result = registry.registerProvider(makeCloudflareProvider());

      expect(result.success).toBe(false);
      expect(result.success === false && result.error).toContain("frozen");
    });
  });

  describe("getProvider", () => {
    it("returns registered provider", () => {
      const registry = createProviderRegistry();
      const azure = makeAzureProvider();
      registry.registerProvider(azure);

      const result = registry.getProvider("azure");

      expect(result.success).toBe(true);
      expect(result.success === true && result.data.displayName).toBe("Microsoft Azure");
    });

    it("returns typed failure for unknown provider", () => {
      const registry = createProviderRegistry();

      const result = registry.getProvider("azure");

      expect(result.success).toBe(false);
      expect(result.success === false && result.error).toContain("not registered");
    });
  });

  describe("listProviders", () => {
    it("returns empty list when no providers registered", () => {
      const registry = createProviderRegistry();

      expect(registry.listProviders()).toEqual([]);
    });

    it("returns all registered providers", () => {
      const registry = createProviderRegistry();
      registry.registerProvider(makeAzureProvider());
      registry.registerProvider(makeCloudflareProvider());

      const providers = registry.listProviders();

      expect(providers).toHaveLength(2);
      expect(providers.map((p) => p.id)).toContain("azure");
      expect(providers.map((p) => p.id)).toContain("cloudflare");
    });

    it("returns immutable snapshot", () => {
      const registry = createProviderRegistry();
      registry.registerProvider(makeAzureProvider());

      const first = registry.listProviders();
      registry.registerProvider(makeCloudflareProvider());
      const second = registry.listProviders();

      expect(first).toHaveLength(1);
      expect(second).toHaveLength(2);
    });
  });

  describe("hasProvider", () => {
    it("returns true for registered provider", () => {
      const registry = createProviderRegistry();
      registry.registerProvider(makeAzureProvider());

      expect(registry.hasProvider("azure")).toBe(true);
    });

    it("returns false for unregistered provider", () => {
      const registry = createProviderRegistry();

      expect(registry.hasProvider("azure")).toBe(false);
    });
  });

  describe("freeze", () => {
    it("prevents further registrations", () => {
      const registry = createProviderRegistry();
      registry.registerProvider(makeAzureProvider());
      registry.freeze();

      expect(registry.isFrozen).toBe(true);
      expect(registry.registerProvider(makeCloudflareProvider()).success).toBe(false);
    });

    it("does not affect reads", () => {
      const registry = createProviderRegistry();
      registry.registerProvider(makeAzureProvider());
      registry.freeze();

      expect(registry.hasProvider("azure")).toBe(true);
      expect(registry.getProvider("azure").success).toBe(true);
      expect(registry.listProviders()).toHaveLength(1);
    });
  });

  describe("createDefaultProviderRegistry", () => {
    it("registers azure, cloudflare, and okta by default", () => {
      const registry = createDefaultProviderRegistry();

      expect(registry.hasProvider("azure")).toBe(true);
      expect(registry.hasProvider("cloudflare")).toBe(true);
      expect(registry.hasProvider("okta")).toBe(true);
      expect(registry.listProviders()).toHaveLength(3);
    });

    it("returns the azure provider with correct metadata", () => {
      const registry = createDefaultProviderRegistry();
      const result = registry.getProvider("azure");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.displayName).toBe("Microsoft Azure");
        expect(result.data.id).toBe("azure");
        expect(result.data.supportsInventory).toBe(true);
        expect(result.data.supportsEvents).toBe(true);
        expect(result.data.supportsRemediation).toBe(true);
        expect(result.data.portalKeys).toContain("portal.azure.com");
      }
    });

    it("returns the cloudflare provider with correct metadata", () => {
      const registry = createDefaultProviderRegistry();
      const result = registry.getProvider("cloudflare");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.displayName).toBe("Cloudflare");
        expect(result.data.id).toBe("cloudflare");
        expect(result.data.supportsInventory).toBe(true);
        expect(result.data.supportsEvents).toBe(false);
        expect(result.data.supportsRemediation).toBe(false);
        expect(result.data.portalKeys).toContain("dash.cloudflare.com");
      }
    });

    it("returns the okta provider with correct metadata", () => {
      const registry = createDefaultProviderRegistry();
      const result = registry.getProvider("okta");

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.displayName).toBe("Okta");
        expect(result.data.id).toBe("okta");
        expect(result.data.supportsInventory).toBe(true);
        expect(result.data.supportsEvents).toBe(true);
        expect(result.data.supportsRemediation).toBe(false);
        expect(result.data.portalKeys).toContain("okta.admin");
      }
    });

    it("is frozen after initialization", () => {
      const registry = createDefaultProviderRegistry();

      expect(registry.isFrozen).toBe(true);
      expect(registry.registerProvider(makeCloudflareProvider()).success).toBe(false);
    });
  });

  describe("azureProviderDefinition", () => {
    it("has the expected collectors", () => {
      const collectorIds = azureProviderDefinition.collectors.map((c) => c.id);
      expect(collectorIds).toContain("arg");
      expect(collectorIds).toContain("diagnostic-settings");
      expect(collectorIds).toContain("security");
      expect(collectorIds).toContain("keyvault");
      expect(collectorIds).toContain("sql");
      expect(collectorIds).toContain("storage");
    });

    it("has the expected auth profiles", () => {
      const profileIds = azureProviderDefinition.authProfiles.map((a) => a.id);
      expect(profileIds).toContain("default");
      expect(profileIds).toContain("service-principal");
    });

    it("has the expected posture checks", () => {
      const checkIds = azureProviderDefinition.postureChecks.map((p) => p.id);
      expect(checkIds).toContain("network-exposure");
      expect(checkIds).toContain("public-access");
      expect(checkIds).toContain("legacy-tls");
      expect(checkIds).toContain("app-config");
    });
  });

  describe("cloudflareProviderDefinition", () => {
    it("has the expected collectors", () => {
      const collectorIds = cloudflareProviderDefinition.collectors.map((c) => c.id);
      expect(collectorIds).toContain("accounts");
      expect(collectorIds).toContain("zones");
      expect(collectorIds).toContain("dns-records");
    });

    it("has the expected auth profiles", () => {
      const profileIds = cloudflareProviderDefinition.authProfiles.map((a) => a.id);
      expect(profileIds).toContain("api-token");
      expect(profileIds).toContain("api-key");
    });

    it("has the expected posture checks", () => {
      const checkIds = cloudflareProviderDefinition.postureChecks.map((p) => p.id);
      expect(checkIds).toContain("dnssec");
      expect(checkIds).toContain("ssl-mode");
    });

    it("has correct capabilities", () => {
      expect(cloudflareProviderDefinition.supportsInventory).toBe(true);
      expect(cloudflareProviderDefinition.supportsEvents).toBe(false);
      expect(cloudflareProviderDefinition.supportsRemediation).toBe(false);
    });
  });

  describe("oktaProviderDefinition", () => {
    it("has the expected collectors", () => {
      const collectorIds = oktaProviderDefinition.collectors.map((c) => c.id);
      expect(collectorIds).toContain("users");
      expect(collectorIds).toContain("groups");
      expect(collectorIds).toContain("applications");
      expect(collectorIds).toContain("system-log");
    });

    it("has guarded admin auth profiles and posture checks", () => {
      const profileIds = oktaProviderDefinition.authProfiles.map((a) => a.id);
      const checkIds = oktaProviderDefinition.postureChecks.map((p) => p.id);
      expect(profileIds).toContain("api-token");
      expect(profileIds).toContain("oauth-private-key");
      expect(checkIds).toContain("mfa-coverage");
      expect(checkIds).toContain("admin-role-review");
    });
  });
});
