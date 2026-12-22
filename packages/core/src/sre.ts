export type SreSignals = {
  totalPrimaryResources: number;
  monitoredResources: number;
  logAnalyticsWorkspaces: number;
  applicationInsightsComponents: number;
  actionGroups: number;
  metricAlerts: number;
  queryAlerts: number;
  dataCollectionRules: number;
  latestDiscoveryAt?: string | null;
  discoveryRuns7d: number;
  failedDiscoveryRuns7d: number;
};

export type SreRecommendation = {
  priority: "High" | "Medium" | "Low";
  title: string;
  detail: string;
};

export type SreOverview = {
  overallScore: number;
  grade: "Strong" | "Developing" | "Minimal" | "Nascent";
  summary: string;
  inventoryFreshnessScore: number;
  observabilityFoundationScore: number;
  alertingScore: number;
  runHealthScore: number;
  diagnosticCoveragePercent: number;
  recommendations: SreRecommendation[];
} & SreSignals;

export function buildSreOverview(signals: SreSignals, now = new Date()): SreOverview {
  const diagnosticCoveragePercent = percentage(signals.monitoredResources, signals.totalPrimaryResources);
  const inventoryFreshnessScore = computeInventoryFreshnessScore(signals, now);
  const observabilityFoundationScore = computeObservabilityFoundationScore(signals, diagnosticCoveragePercent);
  const alertingScore = computeAlertingScore(signals);
  const runHealthScore = computeRunHealthScore(signals);

  const overallScore = round1(
    inventoryFreshnessScore * 0.25
      + observabilityFoundationScore * 0.35
      + alertingScore * 0.25
      + runHealthScore * 0.15,
  );

  const grade =
    overallScore >= 85 ? "Strong" : overallScore >= 65 ? "Developing" : overallScore >= 40 ? "Minimal" : "Nascent";

  return {
    ...signals,
    diagnosticCoveragePercent,
    inventoryFreshnessScore,
    observabilityFoundationScore,
    alertingScore,
    runHealthScore,
    overallScore,
    grade,
    summary: summarizeGrade(grade),
    recommendations: buildRecommendations(signals, diagnosticCoveragePercent, now),
  };
}

function computeInventoryFreshnessScore(signals: SreSignals, now: Date): number {
  const stalenessScore = computeStalenessScore(signals.latestDiscoveryAt, now);
  const cadenceScore = Math.min((signals.discoveryRuns7d / 7) * 100, 100);
  return round1(stalenessScore * 0.65 + cadenceScore * 0.35);
}

function computeStalenessScore(latestDiscoveryAt: string | null | undefined, now: Date): number {
  if (!latestDiscoveryAt) {
    return 0;
  }

  const observed = new Date(latestDiscoveryAt);
  const ageHours = (now.getTime() - observed.getTime()) / (60 * 60 * 1000);

  if (!Number.isFinite(ageHours) || ageHours < 0) {
    return 0;
  }

  if (ageHours <= 24) {
    return 100;
  }

  if (ageHours <= 72) {
    return 70;
  }

  if (ageHours <= 168) {
    return 40;
  }

  return 10;
}

function computeObservabilityFoundationScore(signals: SreSignals, diagnosticCoveragePercent: number): number {
  const workspaceScore = signals.logAnalyticsWorkspaces > 0 ? 30 : 0;
  const appInsightsScore = signals.applicationInsightsComponents > 0 ? 20 : 0;
  const dataCollectionScore = signals.dataCollectionRules > 0 ? 15 : 0;
  const diagnosticCoverageScore = diagnosticCoveragePercent * 0.35;

  return round1(workspaceScore + appInsightsScore + dataCollectionScore + diagnosticCoverageScore);
}

function computeAlertingScore(signals: SreSignals): number {
  const metricAlertScore = Math.min(signals.metricAlerts / 5, 1) * 35;
  const queryAlertScore = Math.min(signals.queryAlerts / 5, 1) * 35;
  const actionGroupScore = Math.min(signals.actionGroups / 3, 1) * 30;

  return round1(metricAlertScore + queryAlertScore + actionGroupScore);
}

function computeRunHealthScore(signals: SreSignals): number {
  if (signals.discoveryRuns7d <= 0) {
    return 0;
  }

  const successRuns = Math.max(signals.discoveryRuns7d - signals.failedDiscoveryRuns7d, 0);
  const successRatio = successRuns / signals.discoveryRuns7d;
  const successScore = successRatio * 70;
  const stabilityScore =
    signals.failedDiscoveryRuns7d === 0 ? 30 : signals.failedDiscoveryRuns7d === 1 ? 20 : signals.failedDiscoveryRuns7d === 2 ? 10 : 0;

  return round1(successScore + stabilityScore);
}

function buildRecommendations(
  signals: SreSignals,
  diagnosticCoveragePercent: number,
  now: Date,
): SreRecommendation[] {
  const recommendations: SreRecommendation[] = [];

  if (signals.logAnalyticsWorkspaces === 0) {
    recommendations.push({
      priority: "High",
      title: "Provision a central Log Analytics workspace",
      detail: "No Log Analytics workspace was discovered. Stand up a tenant-standard workspace before attempting broad alerting or diagnostics rollout.",
    });
  }

  if (diagnosticCoveragePercent < 25) {
    recommendations.push({
      priority: "High",
      title: "Expand diagnostic settings coverage",
      detail: `Only ${diagnosticCoveragePercent.toFixed(1)}% of primary resources appear to have diagnostic settings. Start with identity, network, compute, key vault, and data services.`,
    });
  } else if (diagnosticCoveragePercent < 60) {
    recommendations.push({
      priority: "Medium",
      title: "Raise diagnostic settings coverage",
      detail: `Diagnostic settings exist, but coverage is still only ${diagnosticCoveragePercent.toFixed(1)}% of primary resources. Standardize category routing to workspace and archive targets.`,
    });
  }

  if (signals.metricAlerts + signals.queryAlerts === 0) {
    recommendations.push({
      priority: "High",
      title: "Create baseline alert rules",
      detail: "No metric or log query alert rules were discovered. Start with platform health, VM heartbeat, Key Vault failures, firewall denies, and backup failures.",
    });
  }

  if (signals.actionGroups === 0) {
    recommendations.push({
      priority: "High",
      title: "Define notification and escalation action groups",
      detail: "Alert rules are not operationally useful without action groups. Create email, Teams, and ticket-routing action groups aligned to service ownership.",
    });
  }

  if (signals.applicationInsightsComponents === 0) {
    recommendations.push({
      priority: "Medium",
      title: "Introduce application telemetry for critical workloads",
      detail: "No Application Insights components were discovered. For customer-facing or business-critical apps, add request, dependency, exception, and availability telemetry.",
    });
  }

  const stalenessScore = computeStalenessScore(signals.latestDiscoveryAt, now);
  if (stalenessScore < 70) {
    recommendations.push({
      priority: "Medium",
      title: "Stabilize inventory run cadence",
      detail: "The latest successful discovery run is stale or missing. Keep inventory runs current so security and operations reporting stay trustworthy.",
    });
  }

  if (signals.failedDiscoveryRuns7d > 0) {
    recommendations.push({
      priority: signals.failedDiscoveryRuns7d >= 3 ? "High" : "Medium",
      title: "Investigate failed discovery runs",
      detail: `${signals.failedDiscoveryRuns7d} discovery run(s) failed in the last 7 days. Failed inventory jobs will erode trust in every downstream report and export.`,
    });
  }

  return recommendations;
}

function summarizeGrade(grade: SreOverview["grade"]): string {
  switch (grade) {
    case "Strong":
      return "Core observability primitives are present and recent inventory runs look healthy.";
    case "Developing":
      return "Some monitoring foundations exist, but coverage and operational discipline are still uneven.";
    case "Minimal":
      return "Basic monitoring exists, but alerting, diagnostic coverage, or run hygiene are still thin.";
    default:
      return "Observability posture is nascent. Start with workspace, diagnostics, alert routing, and stable inventory runs.";
  }
}

function percentage(numerator: number, denominator: number): number {
  if (denominator <= 0) {
    return 0;
  }

  return round1((numerator / denominator) * 100);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
