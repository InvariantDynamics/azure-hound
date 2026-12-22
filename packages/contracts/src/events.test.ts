import { describe, expect, it } from "vitest";
import { EVENT_SUBJECTS } from "./events.js";
import type { InvestigationCaseCreatedEvent, ThreatHoundEvent, ThreatHoundEventEnvelope } from "./events.js";

describe("event contracts", () => {
  it("defines stable NATS subject names", () => {
    expect(EVENT_SUBJECTS).toEqual({
      cloudflareSourceEvents: "threat_hound.sources.cloudflare.events",
      azureSourceEvents: "threat_hound.sources.azure.events",
      investigationCaseCreated: "threat_hound.investigations.case.created",
      investigationEvidenceCreated: "threat_hound.investigations.evidence.created",
      actionProposed: "threat_hound.actions.proposed",
      actionDecided: "threat_hound.actions.decided",
      toolInvocationAudited: "threat_hound.audit.tool_invocations",
    });
  });

  it("supports a typed investigation case created envelope", () => {
    const event: InvestigationCaseCreatedEvent = {
      id: "evt-1",
      type: "investigation.case.created",
      subject: EVENT_SUBJECTS.investigationCaseCreated,
      occurredAt: "2026-01-01T00:00:00.000Z",
      producer: {
        service: "cli",
        instanceId: "local-dev",
        version: "0.1.0",
      },
      correlationId: "case-1",
      payload: {
        case: {
          id: "case-1",
          type: "suspicious-email",
          severity: "high",
          status: "open",
          title: "Suspicious email",
          scope: {
            providers: ["cloudflare"],
          },
          seedIds: [],
          swarmRunRefs: [],
          metadata: {},
          createdAt: "2026-01-01T00:00:00.000Z",
          updatedAt: "2026-01-01T00:00:00.000Z",
        },
      },
    };

    expect(event.subject).toBe("threat_hound.investigations.case.created");
    expect(event.payload.case.id).toBe("case-1");
  });

  it("models source events as explicit provider subjects", () => {
    const event: ThreatHoundEvent = {
      id: "evt-source-1",
      type: "source.cloudflare.event",
      subject: EVENT_SUBJECTS.cloudflareSourceEvents,
      occurredAt: "2026-01-01T00:00:00.000Z",
      producer: { service: "cloudflare-collector" },
      payload: {
        provider: "cloudflare",
        source: "cloudflare",
        externalId: "ray-1",
        observedAt: "2026-01-01T00:00:00.000Z",
        accountId: "account-1",
        eventType: "waf.block",
        severity: "medium",
        summary: "WAF blocked request",
        raw: { rayId: "ray-1" },
      },
    };

    expect(event.subject).toBe(EVENT_SUBJECTS.cloudflareSourceEvents);
    expect(event.payload.provider).toBe("cloudflare");
  });

  it("keeps the generic envelope reusable for future payloads", () => {
    const event: ThreatHoundEventEnvelope = {
      id: "evt-generic-1",
      type: "action.decided",
      subject: EVENT_SUBJECTS.actionDecided,
      occurredAt: "2026-01-01T00:00:00.000Z",
      producer: { service: "test" },
      payload: {
        actionId: "action-1",
        status: "approved",
      },
    };

    expect(event.payload).toMatchObject({ actionId: "action-1" });
  });
});
