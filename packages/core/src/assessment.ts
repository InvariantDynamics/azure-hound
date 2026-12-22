export type RiskPosture = "Critical" | "High" | "Elevated" | "Moderate" | "Low";
export type RiskSeverity = "Critical" | "High" | "Medium" | "Low";
export type RiskRecommendationPriority = "Immediate" | "Urgent" | "NearTerm" | "Strategic";

export type RiskAssessmentSignals = {
  scopeLabel: string;
  totalResources: number;
  totalResourceGroups: number;
  taggedResources: number;
  untaggedResources: number;
  totalFindings: number;
  criticalFindings: number;
  highFindings: number;
  mediumFindings: number;
  lowFindings: number;
  informationalFindings: number;
  activeAlerts: number;
  unhealthyAssessments: number;
  internetExposedResources: number;
  publicAccessResources: number;
  legacyTlsResources: number;
  secureScorePercent?: number | null;
  remediationTotal: number;
  remediationReadyCount: number;
  remediationResearchRequiredCount: number;
  remediationHighPriorityCount: number;
  overallSreScore: number;
  diagnosticCoveragePercent: number;
  discoveryRuns7d: number;
  failedDiscoveryRuns7d: number;
  latestDiscoveryAt?: string | null;
  subscriptionsImpacted: number;
};

export type RiskAssessmentMetrics = {
  totalResources: number;
  totalResourceGroups: number;
  totalFindings: number;
  criticalFindings: number;
  highFindings: number;
  activeAlerts: number;
  unhealthyAssessments: number;
  internetExposedResources: number;
  publicAccessResources: number;
  legacyTlsResources: number;
  tagCoveragePercent: number;
  untaggedResources: number;
  secureScorePercent?: number | null;
  remediationCoveragePercent: number;
  remediationResearchRequiredCount: number;
  remediationHighPriorityCount: number;
  overallSreScore: number;
  diagnosticCoveragePercent: number;
  discoveryRuns7d: number;
  failedDiscoveryRuns7d: number;
  attackSurfaceRisk: number;
  securityControlRisk: number;
  operationalRisk: number;
  governanceRisk: number;
};

export type RiskFinding = {
  id: string;
  severity: RiskSeverity;
  category: string;
  title: string;
  summary: string;
  impact: string;
  evidence: string[];
};

export type RiskRecommendation = {
  id: string;
  priority: RiskRecommendationPriority;
  title: string;
  detail: string;
};

export type RiskAssessment = {
  generatedAt: string;
  scopeLabel: string;
  overallRiskScore: number;
  posture: RiskPosture;
  headline: string;
  summary: string;
  metrics: RiskAssessmentMetrics;
  findings: RiskFinding[];
  recommendations: RiskRecommendation[];
};

export function buildRiskAssessment(
  signals: RiskAssessmentSignals,
  now = new Date(),
): RiskAssessment {
  const tagCoveragePercent = percentage(signals.taggedResources, signals.totalResources);
  const remediationCoveragePercent = percentage(signals.remediationReadyCount, signals.remediationTotal);

  const attackSurfaceRisk = clamp(
    (signals.internetExposedResources > 0
      ? 42 + Math.min((signals.internetExposedResources - 1) * 7, 20)
      : 0)
    + (signals.publicAccessResources > 0
      ? 28 + Math.min((signals.publicAccessResources - 1) * 5, 18)
      : 0)
    + (signals.legacyTlsResources > 0
      ? 10 + Math.min((signals.legacyTlsResources - 1) * 4, 12)
      : 0),
  );

  const criticalHighFindings = signals.criticalFindings + signals.highFindings;
  const secureScoreRisk = signals.secureScorePercent == null
    ? 16
    : clamp((70 - signals.secureScorePercent) * 1.1);
  const securityControlRisk = clamp(
    (signals.criticalFindings > 0
      ? 34 + Math.min((signals.criticalFindings - 1) * 8, 20)
      : 0)
    + Math.min(signals.highFindings * 2.2, 24)
    + Math.min(signals.unhealthyAssessments * 1.2, 18)
    + secureScoreRisk,
  );

  const stalenessRisk = computeDiscoveryStalenessRisk(signals.latestDiscoveryAt, now);
  const cadenceRisk = signals.discoveryRuns7d >= 7 ? 0 : (7 - signals.discoveryRuns7d) * 4;
  const operationalRisk = clamp(
    Math.max(0, 55 - signals.diagnosticCoveragePercent) * 1.1
    + Math.max(0, 60 - signals.overallSreScore) * 0.8
    + stalenessRisk
    + signals.failedDiscoveryRuns7d * 10
    + cadenceRisk,
  );

  const governanceRisk = clamp(
    Math.max(0, 70 - tagCoveragePercent) * 0.8
    + Math.max(0, 65 - remediationCoveragePercent) * 0.7
    + signals.remediationResearchRequiredCount * 5
    + signals.remediationHighPriorityCount * 2,
  );

  const overallRiskScore = round1(
    attackSurfaceRisk * 0.35
      + securityControlRisk * 0.3
      + operationalRisk * 0.2
      + governanceRisk * 0.15,
  );
  const posture = postureFromScore(overallRiskScore);

  const metrics: RiskAssessmentMetrics = {
    totalResources: signals.totalResources,
    totalResourceGroups: signals.totalResourceGroups,
    totalFindings: signals.totalFindings,
    criticalFindings: signals.criticalFindings,
    highFindings: signals.highFindings,
    activeAlerts: signals.activeAlerts,
    unhealthyAssessments: signals.unhealthyAssessments,
    internetExposedResources: signals.internetExposedResources,
    publicAccessResources: signals.publicAccessResources,
    legacyTlsResources: signals.legacyTlsResources,
    tagCoveragePercent,
    untaggedResources: signals.untaggedResources,
    secureScorePercent: signals.secureScorePercent ?? null,
    remediationCoveragePercent,
    remediationResearchRequiredCount: signals.remediationResearchRequiredCount,
    remediationHighPriorityCount: signals.remediationHighPriorityCount,
    overallSreScore: round1(signals.overallSreScore),
    diagnosticCoveragePercent: round1(signals.diagnosticCoveragePercent),
    discoveryRuns7d: signals.discoveryRuns7d,
    failedDiscoveryRuns7d: signals.failedDiscoveryRuns7d,
    attackSurfaceRisk,
    securityControlRisk,
    operationalRisk,
    governanceRisk,
  };

  const findings = buildFindings(signals, metrics);
  const recommendations = buildRecommendations(signals, metrics, stalenessRisk);

  return {
    generatedAt: now.toISOString(),
    scopeLabel: signals.scopeLabel,
    overallRiskScore,
    posture,
    headline: buildHeadline(posture),
    summary: buildSummary(signals, metrics, posture, criticalHighFindings),
    metrics,
    findings,
    recommendations,
  };
}

function buildFindings(
  signals: RiskAssessmentSignals,
  metrics: RiskAssessmentMetrics,
): RiskFinding[] {
  const findings: RiskFinding[] = [];

  if (signals.internetExposedResources > 0 || signals.publicAccessResources > 0 || signals.legacyTlsResources > 0) {
    findings.push({
      id: "attack-surface",
      severity: severityFromScore(metrics.attackSurfaceRisk),
      category: "Attack Surface",
      title: "Externally reachable services remain exposed",
      summary:
        "Public ingress, public endpoints, or legacy TLS settings are still present in the assessed Azure scope.",
      impact:
        "This raises breach likelihood and expands incident blast radius because internet-reachable services remain available for probing, exploitation, and credential attacks.",
      evidence: [
        `${signals.internetExposedResources} internet-exposed resource(s) detected`,
        `${signals.publicAccessResources} public-access resource(s) detected`,
        `${signals.legacyTlsResources} resource(s) still permitting legacy TLS`,
      ],
    });
  }

  if (signals.criticalFindings > 0 || signals.highFindings > 0 || signals.unhealthyAssessments > 0) {
    findings.push({
      id: "security-controls",
      severity: severityFromScore(metrics.securityControlRisk),
      category: "Security Controls",
      title: "Critical and high-severity control failures are accumulating",
      summary:
        "The current backlog of severe findings indicates that baseline cloud security controls are not consistently enforced.",
      impact:
        "Critical and high findings materially increase the probability of compromise and make it harder to demonstrate a controlled security posture to stakeholders or auditors.",
      evidence: [
        `${signals.criticalFindings} critical finding(s)`,
        `${signals.highFindings} high finding(s)`,
        `${signals.unhealthyAssessments} unhealthy Defender assessment(s)`,
        signals.secureScorePercent == null
          ? "No secure score data available"
          : `Average secure score ${signals.secureScorePercent.toFixed(1)}%`,
      ],
    });
  }

  if (metrics.operationalRisk >= 25) {
    findings.push({
      id: "operations-visibility",
      severity: severityFromScore(metrics.operationalRisk),
      category: "Operational Readiness",
      title: "Observability and inventory freshness are below trustworthy levels",
      summary:
        "The current monitoring and discovery posture is not yet strong enough to support fast, confident detection and response.",
      impact:
        "Weak diagnostic coverage and stale or unreliable discovery runs reduce confidence in downstream reporting, delay investigations, and make outages harder to triage.",
      evidence: [
        `SRE posture score ${signals.overallSreScore.toFixed(1)}`,
        `${signals.diagnosticCoveragePercent.toFixed(1)}% diagnostic coverage`,
        `${signals.discoveryRuns7d} discovery run(s) in the last 7 days`,
        `${signals.failedDiscoveryRuns7d} failed discovery run(s) in the last 7 days`,
      ],
    });
  }

  if (metrics.governanceRisk >= 25) {
    findings.push({
      id: "governance-remediation",
      severity: severityFromScore(metrics.governanceRisk),
      category: "Governance",
      title: "Asset hygiene and remediation readiness are uneven",
      summary:
        "Tagging coverage and deterministic remediation coverage are not yet strong enough to support repeatable assessment and ownership workflows.",
      impact:
        "Weak tagging and a high proportion of research-only remediations slow triage, complicate ownership assignment, and make systematic hardening harder to operationalize.",
      evidence: [
        `${metrics.tagCoveragePercent.toFixed(1)}% tag coverage`,
        `${signals.untaggedResources} untagged resource(s)`,
        `${metrics.remediationCoveragePercent.toFixed(1)}% remediation playbook coverage`,
        `${signals.remediationResearchRequiredCount} remediation item(s) still require manual research`,
      ],
    });
  }

  if (findings.length === 0) {
    findings.push({
      id: "controlled-posture",
      severity: "Low",
      category: "Posture",
      title: "No concentrated risk cluster was detected by the current heuristic",
      summary:
        "The currently ingested inventory, security, and operational signals do not indicate a dominant risk concentration.",
      impact:
        "Continue running the assessment after each discovery and security ingestion cycle so posture changes are detected quickly.",
      evidence: [
        `${signals.totalResources} resource(s) assessed`,
        `${signals.totalFindings} security finding(s) in current snapshot`,
      ],
    });
  }

  return findings.sort((left, right) => severityWeight(right.severity) - severityWeight(left.severity));
}

function buildRecommendations(
  signals: RiskAssessmentSignals,
  metrics: RiskAssessmentMetrics,
  stalenessRisk: number,
): RiskRecommendation[] {
  const recommendations: RiskRecommendation[] = [];

  if (signals.internetExposedResources > 0 || signals.publicAccessResources > 0) {
    recommendations.push({
      id: "reduce-exposure",
      priority: "Immediate",
      title: "Reduce internet and public endpoint exposure",
      detail:
        "Eliminate or tightly constrain public ingress first. Prioritize NSGs, storage public access, SQL public network access, and any publicly reachable management paths.",
    });
  }

  if (signals.criticalFindings > 0 || signals.highFindings >= 5 || (signals.secureScorePercent ?? 0) < 60) {
    recommendations.push({
      id: "burn-down-security-backlog",
      priority: "Immediate",
      title: "Burn down the critical and high-severity security backlog",
      detail:
        "Treat critical and high findings as the primary engineering backlog until the secure score and unhealthy assessment counts materially improve.",
    });
  }

  if (signals.diagnosticCoveragePercent < 40 || signals.overallSreScore < 55) {
    recommendations.push({
      id: "expand-observability",
      priority: "Urgent",
      title: "Expand diagnostic settings and alert coverage",
      detail:
        "Raise telemetry and alert coverage across compute, network, identity, storage, key management, and data services before relying on the platform for assessment-led operations.",
    });
  }

  if (signals.remediationResearchRequiredCount > 0 || metrics.remediationCoveragePercent < 60) {
    recommendations.push({
      id: "increase-remediation-determinism",
      priority: "NearTerm",
      title: "Increase deterministic remediation coverage",
      detail:
        "Convert repeated manual fixes into vetted playbooks so the assessment system can move from observation to repeatable action with less analyst intervention.",
    });
  }

  if (metrics.tagCoveragePercent < 75) {
    recommendations.push({
      id: "enforce-tagging",
      priority: "NearTerm",
      title: "Enforce a minimum tagging baseline",
      detail:
        "Standardize mandatory tags for environment, owner, criticality, and service so findings and recommendations can be routed to accountable teams automatically.",
    });
  }

  if (signals.failedDiscoveryRuns7d > 0 || stalenessRisk >= 20) {
    recommendations.push({
      id: "stabilize-discovery",
      priority: "Urgent",
      title: "Stabilize discovery and ingestion cadence",
      detail:
        "Assessment quality depends on fresh inventory and security data. Investigate failed or stale discovery runs before expanding higher-level reporting.",
    });
  }

  return recommendations.sort((left, right) => priorityWeight(left.priority) - priorityWeight(right.priority));
}

function buildHeadline(posture: RiskPosture): string {
  switch (posture) {
    case "Critical":
      return "Risk posture is critical and requires immediate containment.";
    case "High":
      return "Risk posture is high and requires rapid hardening.";
    case "Elevated":
      return "Risk posture is elevated with multiple material gaps.";
    case "Moderate":
      return "Risk posture is moderate, with targeted hardening still needed.";
    default:
      return "Risk posture is comparatively controlled under the current heuristic.";
  }
}

function buildSummary(
  signals: RiskAssessmentSignals,
  metrics: RiskAssessmentMetrics,
  posture: RiskPosture,
  criticalHighFindings: number,
): string {
  const exposureCount = signals.internetExposedResources + signals.publicAccessResources;
  return `${signals.scopeLabel} currently scores ${metrics.attackSurfaceRisk.toFixed(1)} for attack surface and ${metrics.securityControlRisk.toFixed(1)} for control risk, producing an overall ${posture.toLowerCase()} posture. The strongest drivers are ${criticalHighFindings} critical/high finding(s), ${exposureCount} exposed or public-access resource(s), ${signals.diagnosticCoveragePercent.toFixed(1)}% diagnostic coverage, and ${metrics.remediationCoveragePercent.toFixed(1)}% deterministic remediation coverage.`;
}

function computeDiscoveryStalenessRisk(latestDiscoveryAt: string | null | undefined, now: Date): number {
  if (!latestDiscoveryAt) {
    return 30;
  }

  const observed = new Date(latestDiscoveryAt);
  const ageHours = (now.getTime() - observed.getTime()) / (60 * 60 * 1000);
  if (!Number.isFinite(ageHours) || ageHours < 0) {
    return 20;
  }

  if (ageHours <= 24) return 0;
  if (ageHours <= 72) return 10;
  if (ageHours <= 168) return 20;
  return 30;
}

function postureFromScore(score: number): RiskPosture {
  if (score >= 80) return "Critical";
  if (score >= 60) return "High";
  if (score >= 40) return "Elevated";
  if (score >= 20) return "Moderate";
  return "Low";
}

function severityFromScore(score: number): RiskSeverity {
  if (score >= 75) return "Critical";
  if (score >= 55) return "High";
  if (score >= 30) return "Medium";
  return "Low";
}

function severityWeight(severity: RiskSeverity): number {
  switch (severity) {
    case "Critical":
      return 4;
    case "High":
      return 3;
    case "Medium":
      return 2;
    default:
      return 1;
  }
}

function priorityWeight(priority: RiskRecommendationPriority): number {
  switch (priority) {
    case "Immediate":
      return 1;
    case "Urgent":
      return 2;
    case "NearTerm":
      return 3;
    default:
      return 4;
  }
}

function percentage(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return round1((numerator / denominator) * 100);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(Math.max(value, min), max);
}
