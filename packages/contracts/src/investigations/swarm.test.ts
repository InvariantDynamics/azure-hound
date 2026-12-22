import { describe, expect, it } from "vitest";
import { DEFAULT_SWARM_PROFILES, type AgentType } from "./swarm.js";

describe("swarm contracts", () => {
  it("defines required swarm profiles with budgets", () => {
    expect(DEFAULT_SWARM_PROFILES.map((profile) => profile.id)).toEqual([
      "quick-mail-triage",
      "standard-mail-ir",
      "deep-investigation",
    ]);
    expect(DEFAULT_SWARM_PROFILES[0].budgets.maxToolInvocations).toBeGreaterThan(0);
  });

  it("defines required agent types in quick-mail-triage", () => {
    const agentTypes: readonly AgentType[] = ["intake", "defender-hunter", "osint", "report-writer", "qa-skeptic"];
    const quick = DEFAULT_SWARM_PROFILES.find((profile) => profile.id === "quick-mail-triage");

    expect(quick?.agents).toEqual(agentTypes);
    expect(quick?.taskGraph.map((task) => task.id)).toEqual(agentTypes);
  });

  it("includes proofpoint and cloudflare agents in standard-mail-ir", () => {
    const standard = DEFAULT_SWARM_PROFILES.find((profile) => profile.id === "standard-mail-ir");

    expect(standard?.agents).toEqual([
      "intake",
      "defender-hunter",
      "proofpoint",
      "cloudflare",
      "osint",
      "report-writer",
      "qa-skeptic",
    ]);
    expect(standard?.taskGraph.find((task) => task.id === "report-writer")?.dependsOn).toEqual([
      "defender-hunter",
      "proofpoint",
      "cloudflare",
      "osint",
    ]);
  });
});
