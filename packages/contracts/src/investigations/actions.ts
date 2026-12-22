export type ActionType =
  | "block-sender"
  | "block-url"
  | "purge-message"
  | "quarantine-release"
  | "disable-account"
  | "force-password-reset"
  | "isolate-device"
  | "cloudflare-waf-rule"
  | "cloudflare-gateway-block"
  | "azure-remediation"
  | "create-detection";

export type ActionRisk = "low" | "medium" | "high" | "critical";

export type ActionExecutionStatus = "proposed" | "approved" | "rejected" | "executed" | "failed" | "cancelled";

export interface ActionProposal {
  readonly id: string;
  readonly caseId: string;
  readonly proposedByAgent: string;
  readonly actionType: ActionType;
  readonly risk: ActionRisk;
  readonly requiresApproval: boolean;
  readonly requiredRole?: string;
  readonly requiredPimRole?: string;
  readonly rationale: string;
  readonly supportingEvidenceIds: readonly string[];
  readonly executionStatus: ActionExecutionStatus;
  readonly createdAt: string;
  readonly decidedAt?: string;
  readonly decidedBy?: string;
}
