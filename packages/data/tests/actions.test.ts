import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import { createActionProposal, listActionProposals, setActionProposalStatus } from "../src/repositories/actions.js";

type MockResult = { rows?: unknown[]; rowCount?: number | null };

function createExecutor(results: MockResult[] = []) {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => {
    const next = results.shift() ?? {};
    return { rows: next.rows ?? [], rowCount: next.rowCount ?? null };
  });
  return { executor: { query } as unknown as PoolClient, query };
}

describe("ActionRepository", () => {
  it("creates and lists action proposals", async () => {
    const { executor, query } = createExecutor([{ rowCount: 1 }, { rows: [{ id: "action-1", action_type: "block-url" }] }]);

    const id = await createActionProposal(executor, {
      id: "action-1",
      caseId: "case-1",
      proposedByAgent: "agent:report-writer",
      actionType: "block-url",
      risk: "medium",
      rationale: "Bad URL",
      supportingEvidenceIds: ["ev-1"],
    });
    const rows = await listActionProposals(executor, { caseId: "case-1" });

    expect(id).toBe("action-1");
    expect(rows).toEqual([{ id: "action-1", action_type: "block-url" }]);
    expect(String(query.mock.calls[0]?.[0])).toContain("INSERT INTO action_proposals");
    expect(query.mock.calls[0]?.[1]?.[9]).toBe(JSON.stringify(["ev-1"]));
  });

  it("approves only proposed approval-required actions", async () => {
    const { executor, query } = createExecutor([{ rowCount: 1 }, { rowCount: 0 }]);

    const approved = await setActionProposalStatus(executor, "action-1", "case-1", "approved", "analyst@example.com", ["Security Operator"]);
    const second = await setActionProposalStatus(executor, "action-1", "case-1", "approved", "analyst@example.com", ["Security Operator"]);

    expect(approved).toBe(true);
    expect(second).toBe(false);
    expect(String(query.mock.calls[0]?.[0])).toContain("requires_approval = TRUE");
    expect(String(query.mock.calls[0]?.[0])).toContain("case_id = $2");
  });

  it("rejects proposed approval-required actions", async () => {
    const { executor, query } = createExecutor([{ rowCount: 1 }]);

    const rejected = await setActionProposalStatus(executor, "action-1", "case-1", "rejected", "analyst@example.com", ["Security Operator"], ["Security Administrator"]);

    expect(rejected).toBe(true);
    expect(query.mock.calls[0]?.[1]).toEqual(["action-1", "case-1", "rejected", "analyst@example.com", ["Security Operator"], ["Security Administrator"]]);
  });
});
