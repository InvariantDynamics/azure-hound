import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("action proposal migration", () => {
  it("creates action_proposals table with approval fields", async () => {
    const sql = await readFile(resolve(process.cwd(), "migrations/018_action_proposals.sql"), "utf8");

    expect(sql).toContain("CREATE TABLE IF NOT EXISTS action_proposals");
    expect(sql).toContain("requires_approval BOOLEAN NOT NULL DEFAULT TRUE");
    expect(sql).toContain("supporting_evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb");
    expect(sql).toContain("action_proposals_status_idx");
  });
});
