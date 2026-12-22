import type { ToolDefinition, ToolInvocationRequest, ToolInvocationResult } from "@threat-hound/contracts";

export interface ToolPrincipal {
  readonly roles: readonly string[];
  readonly activePimRoles: readonly string[];
}

export interface ToolGatewayRequest extends ToolInvocationRequest {
  readonly principal: ToolPrincipal;
}

export interface ToolHandlerResult {
  readonly output?: Readonly<Record<string, unknown>>;
  readonly evidence?: Readonly<Record<string, unknown>>;
}

export type ToolHandler = (request: ToolGatewayRequest) => Promise<ToolHandlerResult>;

export interface ToolAuditEntry {
  readonly invocationId: string;
  readonly caseId: string;
  readonly toolId: string;
  readonly requestedBy: string;
  readonly status: "succeeded" | "failed" | "blocked";
  readonly reason?: string;
  readonly createdAt: string;
}

export interface EvidenceCaptureInput {
  readonly caseId: string;
  readonly toolId: string;
  readonly requestedBy: string;
  readonly output: Readonly<Record<string, unknown>>;
}

export interface ToolGatewayOptions {
  readonly now?: () => number;
  readonly evidenceCapture?: (input: EvidenceCaptureInput) => Promise<readonly string[]>;
  readonly queryBudget?: number;
}

interface RegisteredTool {
  readonly definition: ToolDefinition;
  readonly handler: ToolHandler;
}

type RateBucket = {
  windowStartedAt: number;
  count: number;
};

function missing(required: readonly string[], actual: readonly string[]): readonly string[] {
  return required.filter((role) => !actual.includes(role));
}

function blocked(invocationId: string, reason: string): ToolInvocationResult {
  return { invocationId, status: "blocked", evidenceIds: [], error: reason };
}

function extractEvidenceIds(value: Readonly<Record<string, unknown>> | undefined): readonly string[] {
  const evidenceIds = value?.evidenceIds;
  return Array.isArray(evidenceIds) ? evidenceIds.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
}

function uniqueEvidenceIds(values: readonly string[]): readonly string[] {
  return Array.from(new Set(values));
}

export function generatePimActivationJustification(definition: ToolDefinition, request: ToolInvocationRequest): string {
  return [
    `Activate PIM roles for ${definition.name}.`,
    `Case: ${request.caseId}.`,
    `Requested by: ${request.requestedBy}.`,
    `Required roles: ${definition.permission.requiredPimRoles.join(", ") || "none"}.`,
  ].join(" ");
}

export class ToolGateway {
  private readonly tools = new Map<string, RegisteredTool>();
  private readonly rateBuckets = new Map<string, RateBucket>();
  private readonly auditEntries: ToolAuditEntry[] = [];
  private readonly now: () => number;
  private readonly evidenceCapture?: (input: EvidenceCaptureInput) => Promise<readonly string[]>;
  private remainingBudget: number;

  constructor(options: ToolGatewayOptions = {}) {
    this.now = options.now ?? Date.now;
    this.evidenceCapture = options.evidenceCapture;
    this.remainingBudget = options.queryBudget ?? Number.POSITIVE_INFINITY;
  }

  registerTool(definition: ToolDefinition, handler: ToolHandler): void {
    if (this.tools.has(definition.id)) {
      throw new Error(`Tool already registered: ${definition.id}`);
    }
    this.tools.set(definition.id, { definition, handler });
  }

  listTools(): readonly ToolDefinition[] {
    return Array.from(this.tools.values()).map((entry) => entry.definition);
  }

  getAuditEntries(): readonly ToolAuditEntry[] {
    return this.auditEntries;
  }

  private audit(invocationId: string, request: ToolGatewayRequest, status: ToolAuditEntry["status"], reason?: string): void {
    this.auditEntries.push({
      invocationId,
      caseId: request.caseId,
      toolId: request.toolId,
      requestedBy: request.requestedBy,
      status,
      reason,
      createdAt: new Date(this.now()).toISOString(),
    });
  }

  private checkRateLimit(definition: ToolDefinition): string | undefined {
    if (!definition.rateLimit) {
      return undefined;
    }

    const currentTime = this.now();
    const bucket = this.rateBuckets.get(definition.id);
    if (!bucket || currentTime - bucket.windowStartedAt >= definition.rateLimit.windowMs) {
      this.rateBuckets.set(definition.id, { windowStartedAt: currentTime, count: 1 });
      return undefined;
    }

    if (bucket.count >= definition.rateLimit.maxInvocations) {
      return `Rate limit exceeded for ${definition.id}.`;
    }

    bucket.count += 1;
    return undefined;
  }

  async invoke(request: ToolGatewayRequest): Promise<ToolInvocationResult> {
    const invocationId = `${request.toolId}:${this.now()}`;
    const registered = this.tools.get(request.toolId);
    if (!registered) {
      const result = blocked(invocationId, `Unknown tool: ${request.toolId}`);
      this.audit(invocationId, request, "blocked", result.error);
      return result;
    }

    const { definition, handler } = registered;
    const missingRoles = missing(definition.permission.requiredRoles, request.principal.roles);
    if (missingRoles.length > 0) {
      const result = blocked(invocationId, `Missing required roles: ${missingRoles.join(", ")}`);
      this.audit(invocationId, request, "blocked", result.error);
      return result;
    }

    const missingPimRoles = missing(definition.permission.requiredPimRoles, request.principal.activePimRoles);
    if (missingPimRoles.length > 0) {
      const result = blocked(invocationId, generatePimActivationJustification(definition, request));
      this.audit(invocationId, request, "blocked", result.error);
      return result;
    }

    if ((definition.permission.requiresApproval || definition.permission.destructive) && !request.approved) {
      const result = blocked(invocationId, `Approval required for ${definition.id}.`);
      this.audit(invocationId, request, "blocked", result.error);
      return result;
    }

    const rateLimitError = this.checkRateLimit(definition);
    if (rateLimitError) {
      const result = blocked(invocationId, rateLimitError);
      this.audit(invocationId, request, "blocked", result.error);
      return result;
    }

    if (this.remainingBudget <= 0) {
      const result = blocked(invocationId, "Query budget exhausted.");
      this.audit(invocationId, request, "blocked", result.error);
      return result;
    }
    this.remainingBudget -= 1;

    try {
      const handlerResult = await handler(request);
      const output = handlerResult.output ?? {};
      const capturedEvidenceIds = definition.capturesEvidence && this.evidenceCapture ? await this.evidenceCapture({
        caseId: request.caseId,
        toolId: request.toolId,
        requestedBy: request.requestedBy,
        output: handlerResult.evidence ?? output,
      }) : [];
      const evidenceIds = uniqueEvidenceIds([
        ...capturedEvidenceIds,
        ...extractEvidenceIds(handlerResult.evidence),
        ...extractEvidenceIds(output),
      ]);
      this.audit(invocationId, request, "succeeded");
      return { invocationId, status: "succeeded", output, evidenceIds };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Tool invocation failed.";
      this.audit(invocationId, request, "failed", message);
      return { invocationId, status: "failed", evidenceIds: [], error: message };
    }
  }
}
