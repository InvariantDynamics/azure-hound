import { describe, expect, it } from "vitest";
import { buildQuickMailTriageTaskGraph, planCase } from "../src/plan-case.js";

describe("quick-mail-triage case planner", () => {
  it("builds task graph in agent execution order", () => {
    expect(buildQuickMailTriageTaskGraph().map((task) => task.id)).toEqual([
      "intake",
      "defender-hunter",
      "osint",
      "report-writer",
      "qa-skeptic",
    ]);
  });

  it("plans queued tasks when budget is sufficient", () => {
    const plan = planCase({ caseId: "case-1", remainingToolInvocations: 10 });

    expect(plan.blocked).toBe(false);
    expect(plan.tasks.every((task) => task.status === "queued")).toBe(true);
  });

  it("plans standard-mail-ir with proofpoint and cloudflare agents", () => {
    const plan = planCase({ caseId: "case-1", profileId: "standard-mail-ir", remainingToolInvocations: 25 });

    expect(plan.tasks.map((task) => task.id)).toEqual([
      "intake",
      "defender-hunter",
      "proofpoint",
      "cloudflare",
      "osint",
      "report-writer",
      "qa-skeptic",
    ]);
    expect(plan.tasks.find((task) => task.id === "report-writer")?.dependsOn).toEqual([
      "defender-hunter",
      "proofpoint",
      "cloudflare",
      "osint",
    ]);
  });

  it("blocks tasks when budget is insufficient", () => {
    const plan = planCase({ caseId: "case-1", remainingToolInvocations: 1 });

    expect(plan.blocked).toBe(true);
    expect(plan.tasks[0].blockReason).toContain("Insufficient tool invocation budget");
  });
});
