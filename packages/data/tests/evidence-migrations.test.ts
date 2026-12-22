import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("evidence migrations", () => {
  it("creates evidence ledger tables", async () => {
    const itemsSql = await readFile(resolve(process.cwd(), "migrations/015_evidence_items.sql"), "utf8");
    const entitiesSql = await readFile(resolve(process.cwd(), "migrations/016_evidence_entities.sql"), "utf8");
    const queriesSql = await readFile(resolve(process.cwd(), "migrations/017_source_queries.sql"), "utf8");

    expect(itemsSql).toContain("CREATE TABLE IF NOT EXISTS evidence_items");
    expect(itemsSql).toContain("evidence_items_case_id_idx");
    expect(entitiesSql).toContain("CREATE TABLE IF NOT EXISTS evidence_entities");
    expect(entitiesSql).toContain("REFERENCES evidence_items(id) ON DELETE CASCADE");
    expect(queriesSql).toContain("CREATE TABLE IF NOT EXISTS source_queries");
    expect(queriesSql).toContain("CREATE TABLE IF NOT EXISTS tool_invocations");
    expect(queriesSql).toContain("tool_invocations_status_idx");
  });
});
