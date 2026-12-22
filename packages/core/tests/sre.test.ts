import { describe, expect, it } from "vitest";
import { buildSreOverview } from "../src/sre.js";

describe("buildSreOverview", () => {
  it("scores a mature-enough posture above minimal", () => {
    const overview = buildSreOverview(
      {
        totalPrimaryResources: 100,
        monitoredResources: 85,
        logAnalyticsWorkspaces: 2,
        applicationInsightsComponents: 3,
        actionGroups: 4,
        metricAlerts: 8,
        queryAlerts: 6,
        dataCollectionRules: 2,
        latestDiscoveryAt: "2026-03-13T11:00:00.000Z",
        discoveryRuns7d: 9,
        failedDiscoveryRuns7d: 0,
      },
      new Date("2026-03-13T12:00:00.000Z"),
    );

    expect(overview.grade).toBe("Strong");
    expect(overview.overallScore).toBeGreaterThanOrEqual(85);
    expect(overview.recommendations).toHaveLength(0);
  });

  it("flags missing observability basics as nascent", () => {
    const overview = buildSreOverview(
      {
        totalPrimaryResources: 120,
        monitoredResources: 4,
        logAnalyticsWorkspaces: 0,
        applicationInsightsComponents: 0,
        actionGroups: 0,
        metricAlerts: 0,
        queryAlerts: 0,
        dataCollectionRules: 0,
        latestDiscoveryAt: null,
        discoveryRuns7d: 1,
        failedDiscoveryRuns7d: 1,
      },
      new Date("2026-03-13T12:00:00.000Z"),
    );

    expect(overview.grade).toBe("Nascent");
    expect(overview.diagnosticCoveragePercent).toBeLessThan(5);
    expect(overview.recommendations.some((item) => item.title.includes("Log Analytics"))).toBe(true);
    expect(overview.recommendations.some((item) => item.title.includes("baseline alert"))).toBe(true);
  });
});
