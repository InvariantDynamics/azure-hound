import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  createInvestigationCase,
  createInvestigationSeed,
  getInvestigationCaseById,
  listInvestigationCases,
  listInvestigationSeeds,
} from "../src/repositories/investigations.js";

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

describe("InvestigationRepository", () => {
  it("creates and lists investigation cases", async () => {
    const { executor, query } = createExecutor([{ rowCount: 1 }, { rows: [{ id: "case-1", ticket_id: "IR-1234" }] }]);

    const id = await createInvestigationCase(executor, {
      id: "case-1",
      type: "suspicious-email",
      title: "Suspicious email",
      ticketId: "IR-1234",
      scope: { providers: ["azure"] },
    });
    const cases = await listInvestigationCases(executor, { ticketId: "IR-1234" });

    expect(id).toBe("case-1");
    expect(cases).toEqual([{ id: "case-1", ticket_id: "IR-1234" }]);
    expect(query).toHaveBeenCalledTimes(2);
    expect(String(query.mock.calls[0]?.[0])).toContain("INSERT INTO investigation_cases");
    expect(query.mock.calls[0]?.[1]?.[7]).toBe(JSON.stringify({ providers: ["azure"] }));
    expect(String(query.mock.calls[1]?.[0])).toContain("FROM investigation_cases");
  });

  it("gets a case and creates/lists seeds", async () => {
    const { executor, query } = createExecutor([
      { rows: [{ id: "case-1" }] },
      { rowCount: 1 },
      { rows: [{ id: "seed-1", case_id: "case-1" }] },
    ]);

    const found = await getInvestigationCaseById(executor, "case-1");
    const seedId = await createInvestigationSeed(executor, {
      id: "seed-1",
      caseId: "case-1",
      kind: "email",
      value: "sender=evil@example.com",
      observedAt: "2026-01-01T00:00:00.000Z",
    });
    const seeds = await listInvestigationSeeds(executor, { caseId: "case-1" });

    expect(found).toEqual({ id: "case-1" });
    expect(seedId).toBe("seed-1");
    expect(seeds).toEqual([{ id: "seed-1", case_id: "case-1" }]);
    expect(String(query.mock.calls[1]?.[0])).toContain("INSERT INTO investigation_seeds");
    expect(String(query.mock.calls[2]?.[0])).toContain("FROM investigation_seeds");
  });
});
