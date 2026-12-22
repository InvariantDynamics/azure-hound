import type { ActionExecutionStatus, ActionProposal } from "./investigations/actions.js";
import type { InvestigationCase } from "./investigations/case.js";
import type { EvidenceItem, EvidenceSource, ToolInvocation } from "./investigations/evidence.js";
import type { ProviderId } from "./providers/provider.js";

export const EVENT_SUBJECTS = {
  cloudflareSourceEvents: "threat_hound.sources.cloudflare.events",
  azureSourceEvents: "threat_hound.sources.azure.events",
  investigationCaseCreated: "threat_hound.investigations.case.created",
  investigationEvidenceCreated: "threat_hound.investigations.evidence.created",
  actionProposed: "threat_hound.actions.proposed",
  actionDecided: "threat_hound.actions.decided",
  toolInvocationAudited: "threat_hound.audit.tool_invocations",
} as const;

export type ThreatHoundEventSubject = (typeof EVENT_SUBJECTS)[keyof typeof EVENT_SUBJECTS];

export type ThreatHoundEventType =
  | "source.cloudflare.event"
  | "source.azure.event"
  | "investigation.case.created"
  | "investigation.evidence.created"
  | "action.proposed"
  | "action.decided"
  | "audit.tool_invocation";

export interface ThreatHoundEventProducer {
  readonly service: string;
  readonly instanceId?: string;
  readonly version?: string;
}

export interface ThreatHoundEventEnvelope<
  TType extends ThreatHoundEventType = ThreatHoundEventType,
  TSubject extends ThreatHoundEventSubject = ThreatHoundEventSubject,
  TPayload extends Readonly<Record<string, unknown>> = Readonly<Record<string, unknown>>,
> {
  readonly id: string;
  readonly type: TType;
  readonly subject: TSubject;
  readonly occurredAt: string;
  readonly producer: ThreatHoundEventProducer;
  readonly correlationId?: string;
  readonly causationId?: string;
  readonly payload: TPayload;
}

export interface SourceEventPayload extends Readonly<Record<string, unknown>> {
  readonly provider: Extract<ProviderId, "azure" | "cloudflare">;
  readonly source: EvidenceSource;
  readonly externalId: string;
  readonly observedAt: string;
  readonly accountId?: string;
  readonly tenantId?: string;
  readonly subscriptionId?: string;
  readonly zoneId?: string;
  readonly eventType: string;
  readonly severity?: string;
  readonly summary?: string;
  readonly raw: Readonly<Record<string, unknown>>;
}

export interface InvestigationCaseCreatedPayload extends Readonly<Record<string, unknown>> {
  readonly case: InvestigationCase;
}

export interface InvestigationEvidenceCreatedPayload extends Readonly<Record<string, unknown>> {
  readonly evidence: EvidenceItem;
}

export interface ActionProposedPayload extends Readonly<Record<string, unknown>> {
  readonly action: ActionProposal;
}

export interface ActionDecidedPayload extends Readonly<Record<string, unknown>> {
  readonly actionId: string;
  readonly caseId: string;
  readonly status: Extract<ActionExecutionStatus, "approved" | "rejected" | "cancelled">;
  readonly decidedAt: string;
  readonly decidedBy: string;
  readonly reason?: string;
}

export interface ToolInvocationAuditedPayload extends Readonly<Record<string, unknown>> {
  readonly invocation: ToolInvocation;
}

export type CloudflareSourceEvent = ThreatHoundEventEnvelope<
  "source.cloudflare.event",
  typeof EVENT_SUBJECTS.cloudflareSourceEvents,
  SourceEventPayload & { readonly provider: "cloudflare"; readonly source: "cloudflare" }
>;

export type AzureSourceEvent = ThreatHoundEventEnvelope<
  "source.azure.event",
  typeof EVENT_SUBJECTS.azureSourceEvents,
  SourceEventPayload & { readonly provider: "azure"; readonly source: "azure" }
>;

export type InvestigationCaseCreatedEvent = ThreatHoundEventEnvelope<
  "investigation.case.created",
  typeof EVENT_SUBJECTS.investigationCaseCreated,
  InvestigationCaseCreatedPayload
>;

export type InvestigationEvidenceCreatedEvent = ThreatHoundEventEnvelope<
  "investigation.evidence.created",
  typeof EVENT_SUBJECTS.investigationEvidenceCreated,
  InvestigationEvidenceCreatedPayload
>;

export type ActionProposedEvent = ThreatHoundEventEnvelope<
  "action.proposed",
  typeof EVENT_SUBJECTS.actionProposed,
  ActionProposedPayload
>;

export type ActionDecidedEvent = ThreatHoundEventEnvelope<
  "action.decided",
  typeof EVENT_SUBJECTS.actionDecided,
  ActionDecidedPayload
>;

export type ToolInvocationAuditedEvent = ThreatHoundEventEnvelope<
  "audit.tool_invocation",
  typeof EVENT_SUBJECTS.toolInvocationAudited,
  ToolInvocationAuditedPayload
>;

export type ThreatHoundEvent =
  | CloudflareSourceEvent
  | AzureSourceEvent
  | InvestigationCaseCreatedEvent
  | InvestigationEvidenceCreatedEvent
  | ActionProposedEvent
  | ActionDecidedEvent
  | ToolInvocationAuditedEvent;
