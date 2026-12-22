export type ToolCategory = "defender" | "proofpoint" | "okta" | "cloudflare" | "osint" | "azure" | "entra";

export interface ToolPermission {
  readonly requiredRoles: readonly string[];
  readonly requiredPimRoles: readonly string[];
  readonly requiresApproval: boolean;
  readonly destructive: boolean;
}

export interface ToolRateLimit {
  readonly maxInvocations: number;
  readonly windowMs: number;
}

export interface ToolDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: ToolCategory;
  readonly description: string;
  readonly permission: ToolPermission;
  readonly rateLimit?: ToolRateLimit;
  readonly capturesEvidence: boolean;
}

export interface ToolInvocationRequest {
  readonly caseId: string;
  readonly toolId: string;
  readonly requestedBy: string;
  readonly input: Readonly<Record<string, unknown>>;
  readonly approved: boolean;
}

export interface ToolInvocationResult {
  readonly invocationId: string;
  readonly status: "succeeded" | "failed" | "blocked";
  readonly output?: Readonly<Record<string, unknown>>;
  readonly evidenceIds: readonly string[];
  readonly error?: string;
}
