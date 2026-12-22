import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDefaultMigClientForTests } from "@threat-hound/mig-client";

const { getPoolMock, createCaseMock, createSeedMock, getCaseMock, listCasesMock, listSeedsMock, listEvidenceMock, listEvidenceEntitiesMock, listToolInvocationsMock, listActionsMock } = vi.hoisted(() => ({
  getPoolMock: vi.fn(() => ({}) as object),
  createCaseMock: vi.fn(),
  createSeedMock: vi.fn(),
  getCaseMock: vi.fn(),
  listCasesMock: vi.fn(),
  listSeedsMock: vi.fn(),
  listEvidenceMock: vi.fn(),
  listEvidenceEntitiesMock: vi.fn(),
  listToolInvocationsMock: vi.fn(),
  listActionsMock: vi.fn(),
}));

vi.mock("@threat-hound/data", () => ({
  getPool: getPoolMock,
  PortalRegistryRepository: {
    getPortalEntryByKey: vi.fn(),
    listPortalEntries: vi.fn(),
  },
  InvestigationRepository: {
    createInvestigationCase: createCaseMock,
    createInvestigationSeed: createSeedMock,
    getInvestigationCaseById: getCaseMock,
    listInvestigationCases: listCasesMock,
    listInvestigationSeeds: listSeedsMock,
  },
  EvidenceRepository: {
    listEvidenceItems: listEvidenceMock,
    listEvidenceEntities: listEvidenceEntitiesMock,
    listToolInvocations: listToolInvocationsMock,
  },
  ActionRepository: {
    listActionProposals: listActionsMock,
  },
}));

import { formatInvestigationCaseDetails, formatInvestigationCases, investigationCaseDetailsJson, run } from "../src/index.js";

describe("investigate command", () => {
  beforeEach(() => {
    getPoolMock.mockReset().mockImplementation(() => ({}) as object);
    createCaseMock.mockReset();
    createSeedMock.mockReset();
    getCaseMock.mockReset();
    listCasesMock.mockReset();
    listSeedsMock.mockReset();
    listEvidenceMock.mockReset().mockResolvedValue([]);
    listEvidenceEntitiesMock.mockReset().mockResolvedValue([]);
    listToolInvocationsMock.mockReset().mockResolvedValue([]);
    listActionsMock.mockReset();
    resetDefaultMigClientForTests();
  });

  it("starts an investigation case with a seed", async () => {
    createCaseMock.mockResolvedValue("case-1");
    createSeedMock.mockResolvedValue("seed-1");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "investigate",
      "start",
      "--type",
      "suspicious-email",
      "--seed",
      "sender=evil@example.com",
      "--ticket",
      "IR-1234",
      "--swarm",
      "quick-mail-triage",
      "--provider",
      "azure",
    ]);

    expect(code).toBe(0);
    expect(createCaseMock).toHaveBeenCalledWith(expect.anything(), {
      type: "suspicious-email",
      title: "Investigation: suspicious-email",
      ticketId: "IR-1234",
      scope: { providers: ["azure"] },
      swarmRunRefs: [{ runId: "quick-mail-triage-pending", swarm: "quick-mail-triage", status: "queued" }],
    });
    expect(createSeedMock).toHaveBeenCalledWith(expect.anything(), {
      caseId: "case-1",
      kind: "email",
      value: "sender=evil@example.com",
    });
    expect(logSpy.mock.calls[0][0]).toContain("Investigation case created: case-1");

    logSpy.mockRestore();
  });

  it("starts a business email compromise investigation case", async () => {
    createCaseMock.mockResolvedValue("case-bec-1");
    createSeedMock.mockResolvedValue("seed-1");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "investigate",
      "start",
      "--type",
      "business-email-compromise",
      "--seed",
      "sender=vendor-approval@example.test",
      "--ticket",
      "DEMO-BEC-1",
      "--provider",
      "proofpoint",
    ]);

    expect(code).toBe(0);
    expect(createCaseMock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      type: "business-email-compromise",
      title: "Investigation: business-email-compromise",
      ticketId: "DEMO-BEC-1",
      scope: { providers: ["proofpoint"] },
    }));
    expect(logSpy.mock.calls[0][0]).toContain("type: business-email-compromise");

    logSpy.mockRestore();
  });

  it("starts a MIG instance when requested", async () => {
    createCaseMock.mockResolvedValue("case-mig-1");
    createSeedMock.mockResolvedValue("seed-1");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "investigate",
      "start",
      "--type",
      "suspicious-email",
      "--seed",
      "sender=evil@example.com",
      "--provider",
      "proofpoint",
      "--mig",
      "enterprise-sensitive",
      "--mig-ttl",
      "4h",
    ]);

    expect(code).toBe(0);
    expect(logSpy.mock.calls[0][0]).toContain("mig-instance:");
    expect(logSpy.mock.calls[0][0]).toContain("mig-profile: enterprise-sensitive");
    expect(logSpy.mock.calls[0][0]).toContain("mig-sources: proofpoint");

    logSpy.mockRestore();
  });

  it("maps Okta investigation provider scope to MIG sources", async () => {
    createCaseMock.mockResolvedValue("case-okta-1");
    createSeedMock.mockResolvedValue("seed-1");
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "investigate",
      "start",
      "--type",
      "account-compromise",
      "--seed",
      "user=analyst@example.com",
      "--provider",
      "okta",
      "--mig",
      "standard-enterprise",
    ]);

    expect(code).toBe(0);
    expect(createCaseMock).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      scope: { providers: ["okta"] },
    }));
    expect(logSpy.mock.calls[0][0]).toContain("mig-sources: okta");

    logSpy.mockRestore();
  });

  it("rejects investigation MIG sources outside the selected profile", async () => {
    createCaseMock.mockResolvedValue("case-mig-invalid");
    createSeedMock.mockResolvedValue("seed-1");
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run([
      "investigate",
      "start",
      "--type",
      "suspicious-email",
      "--seed",
      "sender=evil@example.com",
      "--mig",
      "public-osint",
      "--mig-sources",
      "proofpoint",
    ]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("not allowed by profile public-osint");
    expect(createCaseMock).not.toHaveBeenCalled();
    expect(createSeedMock).not.toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it("lists investigation cases by ticket", async () => {
    listCasesMock.mockResolvedValue([
      {
        id: "case-1",
        type: "suspicious-email",
        severity: "medium",
        status: "open",
        ticket_id: "IR-1234",
        title: "Investigation: suspicious-email",
      },
    ]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["investigate", "list", "--ticket", "IR-1234"]);

    expect(code).toBe(0);
    expect(listCasesMock).toHaveBeenCalledWith(expect.anything(), { ticketId: "IR-1234" });
    expect(logSpy.mock.calls[0][0]).toContain("case-1");

    logSpy.mockRestore();
  });

  it("shows an investigation case by case ID", async () => {
    getCaseMock.mockResolvedValue({
      id: "case-1",
      type: "suspicious-email",
      severity: "medium",
      status: "open",
      ticket_id: "IR-1234",
      title: "Investigation: suspicious-email",
      scope: { providers: ["proofpoint"] },
    });
    listSeedsMock.mockResolvedValue([{ id: "seed-1", case_id: "case-1", kind: "email", value: "evil@example.com", source: null }]);
    listEvidenceMock.mockResolvedValue([
      {
        id: "ev-1",
        case_id: "case-1",
        source: "defender",
        type: "email-event",
        confidence: "high",
        sensitivity: "internal",
        title: "Email delivered",
        summary: "Suspicious sender reached mailbox",
      },
    ]);
    listEvidenceEntitiesMock.mockResolvedValue([{ id: "entity-1", evidence_id: "ev-1", kind: "email", value: "evil@example.com", confidence: "high" }]);
    listToolInvocationsMock.mockResolvedValue([
      {
        id: "tool-1",
        case_id: "case-1",
        tool_name: "defender.email.search",
        tool_category: "defender",
        requested_by: "agent:intake",
        status: "succeeded",
        input_summary: "Search suspicious sender",
        error: null,
      },
    ]);
    listActionsMock.mockResolvedValue([
      {
        id: "action-1",
        case_id: "case-1",
        action_type: "disable-user",
        risk: "high",
        requires_approval: true,
        execution_status: "proposed",
        rationale: "Compromise containment",
      },
    ]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["investigate", "show", "case-1"]);

    expect(code).toBe(0);
    expect(getCaseMock).toHaveBeenCalledWith(expect.anything(), "case-1");
    expect(listCasesMock).not.toHaveBeenCalled();
    expect(listSeedsMock).toHaveBeenCalledWith(expect.anything(), { caseId: "case-1" });
    expect(listEvidenceMock).toHaveBeenCalledWith(expect.anything(), { caseId: "case-1" });
    expect(listEvidenceEntitiesMock).toHaveBeenCalledWith(expect.anything(), "ev-1");
    expect(listToolInvocationsMock).toHaveBeenCalledWith(expect.anything(), { caseId: "case-1" });
    expect(listActionsMock).toHaveBeenCalledWith(expect.anything(), { caseId: "case-1" });
    const output = logSpy.mock.calls[0][0] as string;
    expect(output).toContain("CASE case-1");
    expect(output).toContain("seed-1\temail\tevil@example.com");
    expect(output).toContain("EVIDENCE");
    expect(output).toContain("ev-1\tdefender\temail-event\thigh\tinternal\tEmail delivered\tSuspicious sender reached mailbox");
    expect(output).toContain("  entity\temail\tevil@example.com\thigh");
    expect(output).toContain("TOOL INVOCATIONS");
    expect(output).toContain("tool-1\tdefender.email.search\tdefender\tsucceeded\tagent:intake\tSearch suspicious sender");
    expect(output).toContain("action-1\tcase-1\tdisable-user\thigh\tproposed\ttrue\tCompromise containment");

    logSpy.mockRestore();
  });

  it("shows investigation cases by ticket ID", async () => {
    getCaseMock.mockResolvedValue(null);
    listCasesMock.mockResolvedValue([
      {
        id: "case-2",
        type: "suspicious-url",
        severity: "high",
        status: "triaging",
        ticket_id: "IR-5678",
        title: "URL investigation",
      },
    ]);
    listSeedsMock.mockResolvedValue([{ id: "seed-2", case_id: "case-2", kind: "url", value: "https://bad.example", source: "analyst" }]);
    listActionsMock.mockResolvedValue([]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["investigate", "show", "IR-5678"]);

    expect(code).toBe(0);
    expect(getCaseMock).toHaveBeenCalledWith(expect.anything(), "IR-5678");
    expect(listCasesMock).toHaveBeenCalledWith(expect.anything(), { ticketId: "IR-5678" });
    expect(logSpy.mock.calls[0][0]).toContain("CASE case-2");

    logSpy.mockRestore();
  });

  it("shows investigation case details as JSON", async () => {
    getCaseMock.mockResolvedValue({
      id: "case-json",
      type: "account-compromise",
      severity: "critical",
      status: "open",
      ticket_id: "IR-JSON",
      title: "Account compromise",
    });
    listSeedsMock.mockResolvedValue([{ id: "seed-json", case_id: "case-json", kind: "email", value: "user@example.com", source: null }]);
    listEvidenceMock.mockResolvedValue([
      {
        id: "ev-json",
        case_id: "case-json",
        source: "azure",
        type: "signin-risk",
        confidence: "confirmed",
        sensitivity: "confidential",
        title: "Impossible travel",
        summary: "Risky sign-in detected",
      },
    ]);
    listEvidenceEntitiesMock.mockResolvedValue([{ id: "entity-json", evidence_id: "ev-json", kind: "user", value: "user@example.com", confidence: "confirmed" }]);
    listToolInvocationsMock.mockResolvedValue([
      {
        id: "tool-json",
        case_id: "case-json",
        tool_name: "azure.signin.risk",
        tool_category: "azure",
        requested_by: "agent:defender-hunter",
        status: "succeeded",
        input_summary: "Search risky sign-ins",
        error: null,
      },
    ]);
    listActionsMock.mockResolvedValue([
      {
        id: "action-json",
        case_id: "case-json",
        action_type: "disable-user",
        risk: "high",
        requires_approval: true,
        execution_status: "proposed",
        rationale: "Containment",
      },
    ]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["investigate", "show", "case-json", "--json"]);

    expect(code).toBe(0);
    const parsed = JSON.parse(logSpy.mock.calls[0][0] as string) as {
      cases: Array<{ case: { id: string }; seeds: Array<{ id: string }>; evidence: Array<{ id: string; entities: Array<{ id: string }> }>; toolInvocations: Array<{ id: string }>; actions: Array<{ id: string }> }>;
    };
    expect(parsed.cases).toHaveLength(1);
    expect(parsed.cases[0]?.case.id).toBe("case-json");
    expect(parsed.cases[0]?.seeds[0]?.id).toBe("seed-json");
    expect(parsed.cases[0]?.evidence[0]?.id).toBe("ev-json");
    expect(parsed.cases[0]?.evidence[0]?.entities[0]?.id).toBe("entity-json");
    expect(parsed.cases[0]?.toolInvocations[0]?.id).toBe("tool-json");
    expect(parsed.cases[0]?.actions[0]?.id).toBe("action-json");

    logSpy.mockRestore();
  });

  it("returns not found when show cannot resolve a case or ticket", async () => {
    getCaseMock.mockResolvedValue(null);
    listCasesMock.mockResolvedValue([]);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["investigate", "show", "missing"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toBe("Investigation case not found: missing");
    expect(listSeedsMock).not.toHaveBeenCalled();
    expect(listEvidenceMock).not.toHaveBeenCalled();
    expect(listEvidenceEntitiesMock).not.toHaveBeenCalled();
    expect(listToolInvocationsMock).not.toHaveBeenCalled();
    expect(listActionsMock).not.toHaveBeenCalled();

    errorSpy.mockRestore();
  });

  it("rejects unknown investigation type", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["investigate", "start", "--type", "not-real", "--seed", "x"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown investigation type");
    expect(errorSpy.mock.calls[1][0]).toContain("business-email-compromise");
    expect(errorSpy.mock.calls[1][0]).toContain("dlp-incident");

    errorSpy.mockRestore();
  });
});

describe("formatInvestigationCases", () => {
  it("formats rows deterministically", () => {
    const text = formatInvestigationCases([
      {
        id: "case-1",
        type: "suspicious-url",
        severity: "high",
        status: "triaging",
        ticket_id: "IR-1",
        title: "URL case",
      },
    ]);

    expect(text).toContain("CASES");
    expect(text).toContain("case-1\tsuspicious-url\thigh\ttriaging\tIR-1\tURL case");
  });
});

describe("formatInvestigationCaseDetails", () => {
  it("formats case details, seeds, and actions deterministically", () => {
    const text = formatInvestigationCaseDetails(
      {
        id: "case-1",
        type: "suspicious-url",
        severity: "high",
        status: "triaging",
        ticket_id: "IR-1",
        title: "URL case",
        scope: { providers: ["cloudflare"] },
      },
      [{ id: "seed-1", case_id: "case-1", kind: "url", value: "https://bad.example", source: "analyst" }],
      [
        {
          id: "action-1",
          case_id: "case-1",
          action_type: "block-url",
          risk: "medium",
          requires_approval: true,
          execution_status: "proposed",
          rationale: "Bad URL",
        },
      ],
      [
        {
          id: "ev-1",
          case_id: "case-1",
          source: "cloudflare",
          type: "waf-event",
          confidence: "confirmed",
          sensitivity: "internal",
          title: "WAF block",
          summary: "Exploit attempt blocked",
        },
      ],
      new Map([["ev-1", [{ id: "entity-1", evidence_id: "ev-1", kind: "ip", value: "203.0.113.10", confidence: "confirmed" }]]]),
      [
        {
          id: "tool-1",
          case_id: "case-1",
          tool_name: "cloudflare.waf.events",
          tool_category: "cloudflare",
          requested_by: "agent:cloudflare",
          status: "failed",
          input_summary: "Search WAF events",
          error: "rate limited",
        },
      ],
    );

    expect(text).toContain("CASE case-1");
    expect(text).toContain("scope: {\"providers\":[\"cloudflare\"]}");
    expect(text).toContain("SEEDS");
    expect(text).toContain("seed-1\turl\thttps://bad.example\tanalyst");
    expect(text).toContain("EVIDENCE");
    expect(text).toContain("ev-1\tcloudflare\twaf-event\tconfirmed\tinternal\tWAF block\tExploit attempt blocked");
    expect(text).toContain("  entity\tip\t203.0.113.10\tconfirmed");
    expect(text).toContain("TOOL INVOCATIONS");
    expect(text).toContain("tool-1\tcloudflare.waf.events\tcloudflare\tfailed\tagent:cloudflare\tSearch WAF events\trate limited");
    expect(text).toContain("ACTIONS");
    expect(text).toContain("action-1\tcase-1\tblock-url\tmedium\tproposed\ttrue\tBad URL");
  });
});

describe("investigationCaseDetailsJson", () => {
  it("returns the case, seeds, and actions without lossy formatting", () => {
    const details = investigationCaseDetailsJson(
      {
        id: "case-1",
        type: "suspicious-url",
        severity: "high",
        status: "triaging",
        ticket_id: "IR-1",
        title: "URL case",
        metadata: { confidence: 0.9 },
      },
      [{ id: "seed-1", case_id: "case-1", kind: "url", value: "https://bad.example", source: "analyst" }],
      [
        {
          id: "action-1",
          case_id: "case-1",
          action_type: "block-url",
          risk: "medium",
          requires_approval: true,
          execution_status: "proposed",
          rationale: "Bad URL",
        },
      ],
      [
        {
          id: "ev-1",
          case_id: "case-1",
          source: "osint",
          type: "url-reputation",
          confidence: "high",
          sensitivity: "public",
          title: "URL reputation",
          summary: "Known phishing URL",
        },
      ],
      new Map([["ev-1", [{ id: "entity-1", evidence_id: "ev-1", kind: "url", value: "https://bad.example", confidence: "high" }]]]),
      [
        {
          id: "tool-1",
          case_id: "case-1",
          tool_name: "osint.url.reputation",
          tool_category: "osint",
          requested_by: "agent:osint",
          status: "succeeded",
          input_summary: "Check URL reputation",
          error: null,
        },
      ],
    ) as { case: { metadata: { confidence: number } }; seeds: Array<{ id: string }>; evidence: Array<{ id: string; entities: Array<{ id: string }> }>; toolInvocations: Array<{ id: string }>; actions: Array<{ id: string }> };

    expect(details.case.metadata.confidence).toBe(0.9);
    expect(details.seeds[0]?.id).toBe("seed-1");
    expect(details.evidence[0]?.id).toBe("ev-1");
    expect(details.evidence[0]?.entities[0]?.id).toBe("entity-1");
    expect(details.toolInvocations[0]?.id).toBe("tool-1");
    expect(details.actions[0]?.id).toBe("action-1");
  });
});
