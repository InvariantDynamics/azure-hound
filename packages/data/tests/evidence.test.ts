import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import * as EvidenceRepository from "../src/repositories/evidence.js";

type MockResult = {
  rows?: unknown[];
  rowCount?: number | null;
};

function createExecutor(results: MockResult[] = []) {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => {
    const next = results.shift() ?? {};
    return {
      rows: next.rows ?? [],
      rowCount: next.rowCount ?? null,
    };
  });

  return {
    executor: { query } as unknown as PoolClient,
    query,
  };
}

describe("EvidenceRepository", () => {
  it("inserts and queries evidence by case, source, and agent", async () => {
    const { executor, query } = createExecutor([{ rowCount: 1 }, { rows: [{ id: "ev-1", source: "defender" }] }]);

    const id = await EvidenceRepository.insertEvidenceItem(executor, {
      id: "ev-1",
      caseId: "case-1",
      source: "defender",
      agentId: "agent:intake",
      type: "email-event",
      title: "Email delivered",
      content: { sender: "evil@example.com" },
      observedAt: "2026-01-01T00:00:00.000Z",
      capturedAt: "2026-01-01T00:01:00.000Z",
    });
    const rows = await EvidenceRepository.listEvidenceItems(executor, {
      caseId: "case-1",
      source: "defender",
      agentId: "agent:intake",
    });

    expect(id).toBe("ev-1");
    expect(rows).toEqual([{ id: "ev-1", source: "defender" }]);
    expect(String(query.mock.calls[0]?.[0])).toContain("INSERT INTO evidence_items");
    expect(query.mock.calls[0]?.[1]?.[8]).toBe(JSON.stringify({ sender: "evil@example.com" }));
    expect(String(query.mock.calls[1]?.[0])).toContain("FROM evidence_items");
  });

  it("inserts entities, source queries, and tool invocations", async () => {
    const { executor, query } = createExecutor([{ rowCount: 1 }, { rows: [{ id: "entity-1" }] }, { rowCount: 1 }, { rowCount: 1 }, { rows: [{ id: "tool-1" }] }]);

    const entityId = await EvidenceRepository.insertEvidenceEntity(executor, {
      id: "entity-1",
      evidenceId: "ev-1",
      kind: "email",
      value: "evil@example.com",
    });
    const entities = await EvidenceRepository.listEvidenceEntities(executor, "ev-1");
    const queryId = await EvidenceRepository.insertSourceQuery(executor, {
      id: "query-1",
      caseId: "case-1",
      source: "defender",
      query: "EmailEvents",
      actor: "agent:intake",
    });
    const invocationId = await EvidenceRepository.insertToolInvocation(executor, {
      id: "tool-1",
      caseId: "case-1",
      sourceQueryId: queryId,
      toolName: "defender.email.search",
      toolCategory: "defender",
      requestedBy: "agent:intake",
      status: "succeeded",
      inputSummary: "Search sender",
      outputEvidenceIds: ["ev-1"],
    });
    const invocations = await EvidenceRepository.listToolInvocations(executor, {
      caseId: "case-1",
      status: "succeeded",
    });

    expect(entityId).toBe("entity-1");
    expect(entities).toEqual([{ id: "entity-1" }]);
    expect(queryId).toBe("query-1");
    expect(invocationId).toBe("tool-1");
    expect(invocations).toEqual([{ id: "tool-1" }]);
    expect(String(query.mock.calls[0]?.[0])).toContain("INSERT INTO evidence_entities");
    expect(String(query.mock.calls[2]?.[0])).toContain("INSERT INTO source_queries");
    expect(String(query.mock.calls[3]?.[0])).toContain("INSERT INTO tool_invocations");
    expect(String(query.mock.calls[4]?.[0])).toContain("FROM tool_invocations");
    expect(query.mock.calls[4]?.[1]).toEqual(["case-1", "succeeded", 100]);
  });

  it("does not export mutation methods that would rewrite evidence", () => {
    expect("updateEvidenceItem" in EvidenceRepository).toBe(false);
    expect("deleteEvidenceItem" in EvidenceRepository).toBe(false);
  });
});
