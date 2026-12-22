import { describe, expect, it } from "vitest";
import { buildRiskAssessment } from "../src/assessment.js";

describe("buildRiskAssessment", () => {
  it("flags materially exposed estates as critical", () => {
    const assessment = buildRiskAssessment(
      {
        scopeLabel: "Tenant-wide estate",
        totalResources: 140,
        totalResourceGroups: 9,
        taggedResources: 52,
        untaggedResources: 88,
        totalFindings: 84,
        criticalFindings: 4,
        highFindings: 18,
        mediumFindings: 29,
        lowFindings: 25,
        informationalFindings: 8,
        activeAlerts: 5,
        unhealthyAssessments: 16,
        internetExposedResources: 3,
        publicAccessResources: 6,
        legacyTlsResources: 2,
        secureScorePercent: 49.2,
        remediationTotal: 16,
        remediationReadyCount: 7,
        remediationResearchRequiredCount: 9,
        remediationHighPriorityCount: 11,
        overallSreScore: 34.5,
        diagnosticCoveragePercent: 18.2,
        discoveryRuns7d: 4,
        failedDiscoveryRuns7d: 2,
        latestDiscoveryAt: "2026-03-10T10:00:00.000Z",
        subscriptionsImpacted: 2,
      },
      new Date("2026-03-17T10:00:00.000Z"),
    );

    expect(assessment.posture).toBe("Critical");
    expect(assessment.overallRiskScore).toBeGreaterThanOrEqual(80);
    expect(assessment.findings[0]?.category).toBe("Attack Surface");
    expect(assessment.recommendations.some((item) => item.id === "reduce-exposure")).toBe(true);
  });

  it("keeps mature estates below high risk", () => {
    const assessment = buildRiskAssessment(
      {
        scopeLabel: "Subscription abc",
        totalResources: 95,
        totalResourceGroups: 6,
        taggedResources: 88,
        untaggedResources: 7,
        totalFindings: 12,
        criticalFindings: 0,
        highFindings: 2,
        mediumFindings: 4,
        lowFindings: 4,
        informationalFindings: 2,
        activeAlerts: 0,
        unhealthyAssessments: 2,
        internetExposedResources: 0,
        publicAccessResources: 0,
        legacyTlsResources: 0,
        secureScorePercent: 81.4,
        remediationTotal: 6,
        remediationReadyCount: 5,
        remediationResearchRequiredCount: 1,
        remediationHighPriorityCount: 2,
        overallSreScore: 78.3,
        diagnosticCoveragePercent: 72.1,
        discoveryRuns7d: 10,
        failedDiscoveryRuns7d: 0,
        latestDiscoveryAt: "2026-03-17T08:00:00.000Z",
        subscriptionsImpacted: 1,
      },
      new Date("2026-03-17T10:00:00.000Z"),
    );

    expect(["Moderate", "Low", "Elevated"]).toContain(assessment.posture);
    expect(assessment.overallRiskScore).toBeLessThan(60);
    expect(assessment.recommendations.some((item) => item.id === "reduce-exposure")).toBe(false);
  });
});
