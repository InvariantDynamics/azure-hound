import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPoolMock, listCasesMock, listActionsMock, setStatusMock } = vi.hoisted(() => ({
  getPoolMock: vi.fn(() => ({}) as object),
  listCasesMock: vi.fn(),
  listActionsMock: vi.fn(),
  setStatusMock: vi.fn(),
}));

vi.mock("@threat-hound/data", () => ({
  getPool: getPoolMock,
  PortalRegistryRepository: {
    getPortalEntryByKey: vi.fn(),
    listPortalEntries: vi.fn(),
  },
  InvestigationRepository: {
    listInvestigationCases: listCasesMock,
  },
  ActionRepository: {
    listActionProposals: listActionsMock,
    setActionProposalStatus: setStatusMock,
  },
}));

import { formatActionProposals, run } from "../src/index.js";

describe("investigate action commands", () => {
  beforeEach(() => {
    getPoolMock.mockReset().mockImplementation(() => ({}) as object);
    listCasesMock.mockReset();
    listActionsMock.mockReset();
    setStatusMock.mockReset();
  });

  it("lists actions for a ticket by resolving cases", async () => {
    listCasesMock.mockResolvedValue([{ id: "case-1" }]);
    listActionsMock.mockResolvedValue([
      {
        id: "action-1",
        case_id: "case-1",
        action_type: "block-url",
        risk: "medium",
        requires_approval: true,
        execution_status: "proposed",
        rationale: "Bad URL",
      },
    ]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["investigate", "actions", "IR-1234"]);

    expect(code).toBe(0);
    expect(listCasesMock).toHaveBeenCalledWith(expect.anything(), { ticketId: "IR-1234" });
    expect(listActionsMock).toHaveBeenCalledWith(expect.anything(), { caseId: "case-1" });
    expect(logSpy.mock.calls[0][0]).toContain("action-1");

    logSpy.mockRestore();
  });

  it("approves action proposals", async () => {
    listCasesMock.mockResolvedValue([{ id: "case-1" }]);
    setStatusMock.mockResolvedValue(true);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["investigate", "approve-action", "IR-1234", "action-1", "--by", "analyst@example.com", "--role", "Security Operator"]);

    expect(code).toBe(0);
    expect(listCasesMock).toHaveBeenCalledWith(expect.anything(), { ticketId: "IR-1234" });
    expect(setStatusMock).toHaveBeenCalledWith(expect.anything(), "action-1", "case-1", "approved", "analyst@example.com", ["Security Operator"], []);
    expect(logSpy.mock.calls[0][0]).toBe("Action approved: action-1");

    logSpy.mockRestore();
  });

  it("rejects action proposals", async () => {
    listCasesMock.mockResolvedValue([{ id: "case-1" }]);
    setStatusMock.mockResolvedValue(true);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["investigate", "reject-action", "IR-1234", "action-1", "--by", "analyst@example.com", "--pim-role", "Security Administrator"]);

    expect(code).toBe(0);
    expect(listCasesMock).toHaveBeenCalledWith(expect.anything(), { ticketId: "IR-1234" });
    expect(setStatusMock).toHaveBeenCalledWith(expect.anything(), "action-1", "case-1", "rejected", "analyst@example.com", [], ["Security Administrator"]);
    expect(logSpy.mock.calls[0][0]).toBe("Action rejected: action-1");

    logSpy.mockRestore();
  });
});

describe("formatActionProposals", () => {
  it("formats action rows", () => {
    const text = formatActionProposals([
      {
        id: "action-1",
        case_id: "case-1",
        action_type: "block-url",
        risk: "medium",
        requires_approval: true,
        execution_status: "proposed",
        rationale: "Bad URL",
      },
    ]);

    expect(text).toContain("ACTIONS");
    expect(text).toContain("action-1\tcase-1\tblock-url\tmedium\tproposed\ttrue\tBad URL");
  });
});
