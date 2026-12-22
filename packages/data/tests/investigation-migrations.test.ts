import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("investigation migrations", () => {
  it("creates investigation case and seed tables with indexes", async () => {
    const casesSql = await readFile(resolve(process.cwd(), "migrations/013_investigation_cases.sql"), "utf8");
    const seedsSql = await readFile(resolve(process.cwd(), "migrations/014_investigation_seeds.sql"), "utf8");
    const caseTypesSql = await readFile(resolve(process.cwd(), "migrations/019_investigation_case_types.sql"), "utf8");

    expect(casesSql).toContain("CREATE TABLE IF NOT EXISTS investigation_cases");
    expect(casesSql).toContain("investigation_cases_status_idx");
    expect(casesSql).toContain("investigation_cases_type_idx");
    expect(casesSql).toContain("investigation_cases_created_at_idx");
    expect(seedsSql).toContain("CREATE TABLE IF NOT EXISTS investigation_seeds");
    expect(seedsSql).toContain("REFERENCES investigation_cases(id) ON DELETE CASCADE");
    expect(seedsSql).toContain("investigation_seeds_case_id_idx");
    expect(caseTypesSql).toContain("business-email-compromise");
    expect(caseTypesSql).toContain("malware-execution");
    expect(caseTypesSql).toContain("dlp-incident");
  });
});
