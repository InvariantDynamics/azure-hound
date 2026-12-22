import { describe, expect, it } from "vitest";
import { writeInvestigationReport } from "../src/agents/report-writer.js";
import { reviewClaimsForEvidence } from "../src/agents/qa-skeptic.js";

describe("report writer and QA skeptic", () => {
  it("writes reports with evidence citations", () => {
    const report = writeInvestigationReport("case-1", [{ id: "ev-1", title: "Email delivered", summary: "Delivered to one user" }]);

    expect(report).toContain("# Investigation Report: case-1");
    expect(report).toContain("[ev-1] Email delivered");
  });

  it("flags unsupported conclusions", () => {
    const findings = reviewClaimsForEvidence([
      { text: "Sender is malicious", supportingEvidenceIds: ["ev-1"] },
      { text: "User clicked link", supportingEvidenceIds: [] },
    ]);

    expect(findings).toEqual([{ claim: "User clicked link", issue: "Unsupported conclusion: no supporting evidence IDs." }]);
  });
});
