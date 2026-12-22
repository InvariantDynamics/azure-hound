export type ProviderId = "azure" | "cloudflare" | "microsoft-security" | "okta" | "proofpoint" | "crowdstrike" | "zscaler";
export interface ProviderAuthProfileDefinition {
    id: string;
    displayName: string;
    description?: string;
    metadata?: Record<string, unknown>;
}
export interface ProviderCollectorDefinition {
    id: string;
    displayName: string;
    resourceTypes: string[];
    description?: string;
    metadata?: Record<string, unknown>;
}
export interface ProviderPostureCheckDefinition {
    id: string;
    displayName: string;
    description?: string;
    severity?: "Critical" | "High" | "Medium" | "Low" | "Informational" | "Unknown";
    metadata?: Record<string, unknown>;
}
export interface ProviderDefinition {
    id: ProviderId;
    displayName: string;
    domains: string[];
    authProfiles: ProviderAuthProfileDefinition[];
    collectors: ProviderCollectorDefinition[];
    postureChecks: ProviderPostureCheckDefinition[];
    portalKeys: string[];
    supportsInventory: boolean;
    supportsEvents: boolean;
    supportsRemediation: boolean;
}
export interface ProviderResource {
    provider: ProviderId;
    externalId: string;
    tenantId: string | null;
    accountId: string | null;
    subscriptionId: string | null;
    zoneId: string | null;
    resourceGroup: string | null;
    type: string;
    name: string;
    region: string | null;
    tags: Record<string, string>;
    raw: Record<string, unknown>;
}
