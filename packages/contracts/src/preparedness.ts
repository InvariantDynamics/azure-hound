export const SOFTWARE_CAPABILITY_AREAS = [
  "identity-access",
  "privileged-operations",
  "logging-monitoring",
  "detection-alerting",
  "backup-recovery",
  "data-protection",
  "vulnerability-patching",
  "integration-risk",
  "vendor-support",
  "operational-resilience",
] as const;

export const TABLETOP_SCENARIO_TYPES = [
  "identity-compromise",
  "ransomware",
  "cloud-control-plane-compromise",
  "critical-saas-outage",
  "third-party-integration-compromise",
  "public-edge-attack",
] as const;

export const REVIEW_RATINGS = ["not-reviewed", "weak", "partial", "managed", "validated"] as const;

export type SoftwareCapabilityArea = (typeof SOFTWARE_CAPABILITY_AREAS)[number];
export type TabletopScenarioType = (typeof TABLETOP_SCENARIO_TYPES)[number];
export type ReviewRating = (typeof REVIEW_RATINGS)[number];

export type SoftwareCriticality = "critical" | "high" | "medium" | "low";
export type DataClassification = "public" | "internal" | "confidential" | "regulated" | "privileged";
export type SoftwareDeploymentModel = "saas" | "cloud-hosted" | "on-prem" | "endpoint" | "integration" | "custom-app";
export type PreparednessEvidenceBoundary = "self-attested" | "documented" | "tool-observed" | "live-validated";

export interface PreparednessEvidenceRef {
  readonly id: string;
  readonly title: string;
  readonly boundary: PreparednessEvidenceBoundary;
  readonly source?: string;
  readonly capturedAt?: string;
  readonly uri?: string;
  readonly notes?: string;
}

export interface SoftwareSystemProfile {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
  readonly businessOwner: string;
  readonly technicalOwner: string;
  readonly businessProcesses: readonly string[];
  readonly criticality: SoftwareCriticality;
  readonly dataClassification: DataClassification;
  readonly deploymentModel: SoftwareDeploymentModel;
  readonly identityProvider?: string;
  readonly authMethod?: string;
  readonly privilegedAdminModel?: string;
  readonly loggingSummary?: string;
  readonly backupSummary?: string;
  readonly upstreamDependencies: readonly string[];
  readonly downstreamDependencies: readonly string[];
  readonly vendorSupportPath?: string;
  readonly rto?: string;
  readonly rpo?: string;
  readonly manualWorkaround?: string;
  readonly evidenceRefs: readonly PreparednessEvidenceRef[];
}

export interface SoftwareCapabilityAssessment {
  readonly systemId: string;
  readonly area: SoftwareCapabilityArea;
  readonly rating: ReviewRating;
  readonly summary: string;
  readonly gaps: readonly string[];
  readonly evidenceRefs: readonly string[];
  readonly recommendedActions: readonly string[];
}

export interface BusinessServiceRecoveryProfile {
  readonly id: string;
  readonly name: string;
  readonly executiveOwner: string;
  readonly criticality: SoftwareCriticality;
  readonly systemIds: readonly string[];
  readonly vendorDependencies: readonly string[];
  readonly identityDependencies: readonly string[];
  readonly dataStoreDependencies: readonly string[];
  readonly targetRto: string;
  readonly targetRpo: string;
  readonly minimumViableMode: string;
  readonly lastRestoreTestAt?: string;
  readonly manualWorkaround?: string;
  readonly openRisks: readonly string[];
}

export interface TabletopInject {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly expectedDecisions: readonly string[];
  readonly expectedArtifacts: readonly string[];
  readonly elapsedMinutes?: number;
}

export interface TabletopScenario {
  readonly id: string;
  readonly type: TabletopScenarioType;
  readonly title: string;
  readonly objective: string;
  readonly businessServices: readonly string[];
  readonly participatingRoles: readonly string[];
  readonly assumptions: readonly string[];
  readonly injects: readonly TabletopInject[];
  readonly successCriteria: readonly string[];
}

export interface ResponseGameRunbook {
  readonly id: string;
  readonly scenarioId: string;
  readonly caseType: string;
  readonly seedKinds: readonly string[];
  readonly allowedMigProfiles: readonly string[];
  readonly allowedEvidenceBoundary: PreparednessEvidenceBoundary;
  readonly blockedActions: readonly string[];
  readonly reportOutputs: readonly string[];
}
