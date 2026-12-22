import type { ProviderId } from "./provider.js";
type SecuritySeverity = "Critical" | "High" | "Medium" | "Low" | "Informational" | "Unknown";
type ProviderEntityReference = {
    externalId: string;
    kind: string;
    name?: string;
    displayName?: string;
    resourceType?: string;
    metadata?: Record<string, unknown>;
} | string;
export interface RemediationRecommendation {
    summary: string;
    rationale?: string;
    playbookSlug?: string;
    validationSteps: string[];
    references?: string[];
    metadata?: Record<string, unknown>;
}
export interface SecurityEvidenceEvent {
    provider: ProviderId;
    source: string;
    eventType: string;
    occurredAt: string;
    subject: ProviderEntityReference | null;
    actor: ProviderEntityReference | null;
    target: ProviderEntityReference | null;
    ip: string | null;
    domain: string | null;
    url: string | null;
    resourceExternalId: string;
    correlationIds: string[];
    severity: SecuritySeverity;
    raw: Record<string, unknown>;
}
export interface ProviderFinding {
    provider: ProviderId;
    resourceExternalId: string;
    findingKey: string;
    title: string;
    severity: SecuritySeverity;
    status: string;
    evidence: SecurityEvidenceEvent[];
    remediation: RemediationRecommendation | null;
}
export {};
