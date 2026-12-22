import type { ProviderDefinition } from "@threat-hound/contracts";

export const cloudflareProviderDefinition: ProviderDefinition = {
  id: "cloudflare",
  displayName: "Cloudflare",
  domains: ["api.cloudflare.com", "dash.cloudflare.com"],
  authProfiles: [
    {
      id: "api-token",
      displayName: "API Token",
      description: "Cloudflare API token with scoped permissions",
      metadata: { kind: "bearer-token" },
    },
    {
      id: "api-key",
      displayName: "Global API Key",
      description: "Legacy global API key + email authentication",
      metadata: { kind: "api-key" },
    },
  ],
  collectors: [
    {
      id: "accounts",
      displayName: "Cloudflare Accounts",
      resourceTypes: ["cloudflare/account"],
      description: "Collect Cloudflare accounts accessible to the credential",
      metadata: { scope: "account" },
    },
    {
      id: "zones",
      displayName: "DNS Zones",
      resourceTypes: ["cloudflare/zone"],
      description: "Collect DNS zones across discovered accounts",
      metadata: { scope: "account" },
    },
    {
      id: "dns-records",
      displayName: "DNS Records",
      resourceTypes: ["cloudflare/dns-record"],
      description: "Collect DNS records from discovered zones",
      metadata: { scope: "zone" },
    },
  ],
  postureChecks: [
    {
      id: "dnssec",
      displayName: "DNSSEC Enabled",
      description: "Detect zones without DNSSEC enabled",
      severity: "Medium",
      metadata: { category: "dns-security" },
    },
    {
      id: "ssl-mode",
      displayName: "SSL/TLS Mode",
      description: "Detect zones using insecure SSL/TLS modes",
      severity: "High",
      metadata: { category: "encryption" },
    },
  ],
  portalKeys: ["dash.cloudflare.com"],
  supportsInventory: true,
  supportsEvents: false,
  supportsRemediation: false,
};
