import type { ProviderDefinition } from "@threat-hound/contracts";

export const azureProviderDefinition: ProviderDefinition = {
  id: "azure",
  displayName: "Microsoft Azure",
  domains: ["management.azure.com", "login.microsoftonline.com"],
  authProfiles: [
    {
      id: "default",
      displayName: "Default Azure Credential",
      description: "Managed identity, Azure CLI, or environment-based fallback credential chain",
      metadata: { kind: "chained" },
    },
    {
      id: "service-principal",
      displayName: "Service Principal",
      description: "Client ID + Client Secret + Tenant ID authentication",
      metadata: { kind: "client-secret" },
    },
  ],
  collectors: [
    {
      id: "arg",
      displayName: "Azure Resource Graph",
      resourceTypes: ["*"],
      description: "Collect all Azure resources via Azure Resource Graph",
      metadata: { scope: "subscription" },
    },
    {
      id: "diagnostic-settings",
      displayName: "Diagnostic Settings",
      resourceTypes: ["microsoft.insights/diagnosticsettings"],
      description: "Collect diagnostic settings attached to resources",
      metadata: { scope: "resource" },
    },
    {
      id: "security",
      displayName: "Security Findings",
      resourceTypes: [
        "microsoft.security/assessments",
        "microsoft.security/locations/alerts",
        "microsoft.security/securescores",
        "microsoft.network/networksecuritygroups",
      ],
      description: "Collect Defender for Cloud assessments, alerts, secure scores, and network exposure",
      metadata: { scope: "subscription" },
    },
    {
      id: "keyvault",
      displayName: "Key Vault Secrets",
      resourceTypes: ["microsoft.keyvault/vaults/secrets"],
      description: "Collect secrets from discovered Key Vaults",
      metadata: { scope: "vault" },
    },
    {
      id: "sql",
      displayName: "SQL Databases",
      resourceTypes: ["microsoft.sql/servers/databases"],
      description: "Collect databases from discovered SQL servers",
      metadata: { scope: "server" },
    },
    {
      id: "storage",
      displayName: "Storage Containers",
      resourceTypes: ["microsoft.storage/storageaccounts/blobservices/containers"],
      description: "Collect blob containers from discovered storage accounts",
      metadata: { scope: "account" },
    },
  ],
  postureChecks: [
    {
      id: "network-exposure",
      displayName: "Network Exposure",
      description: "Detect NSG rules allowing inbound traffic from the internet",
      severity: "High",
      metadata: { category: "exposure" },
    },
    {
      id: "public-access",
      displayName: "Public Access",
      description: "Detect resources with public network access enabled",
      severity: "High",
      metadata: { category: "exposure" },
    },
    {
      id: "legacy-tls",
      displayName: "Legacy TLS",
      description: "Detect resources allowing TLS 1.0 or TLS 1.1",
      severity: "High",
      metadata: { category: "weak-config" },
    },
    {
      id: "app-config",
      displayName: "App Service Configuration",
      description: "Detect App Services allowing plain HTTP",
      severity: "High",
      metadata: { category: "weak-config" },
    },
  ],
  portalKeys: ["portal.azure.com"],
  supportsInventory: true,
  supportsEvents: true,
  supportsRemediation: true,
};
