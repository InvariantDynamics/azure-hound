export type RiskAssessmentData = {
  generatedAt: string;
  scopeLabel: string;
  overallRiskScore: number;
  posture: string;
  headline: string;
  summary: string;
  metrics: {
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
  findings: Array<{
    id: string;
    severity: string;
    category: string;
    title: string;
    summary: string;
    impact: string;
    evidence: string[];
  }>;
  recommendations: Array<{
    id: string;
    priority: string;
    title: string;
    detail: string;
  }>;
};

export type RiskAssessmentNarrativeData = {
  executiveSummary: string;
  analystNotes: string;
  priorityFocus: string[];
  disclaimer: string;
  generatedAt: string;
};

export type RiskAssessmentSnapshotData = {
  id: string;
  createdAt: string;
  generatedAt: string;
  scopeLabel: string;
  narrativeStatus: string;
  narrativeError?: string | null;
  llmProvider?: string | null;
  llmModel?: string | null;
  assessment: RiskAssessmentData;
  narrative?: RiskAssessmentNarrativeData | null;
};

export type RiskAssessmentQuery = {
  riskAssessment: RiskAssessmentData;
};

export type RiskAssessmentPageQuery = {
  riskAssessment: RiskAssessmentData;
  latestRiskAssessmentSnapshot?: RiskAssessmentSnapshotData | null;
};

export type GenerateRiskAssessmentMutation = {
  generateRiskAssessment: RiskAssessmentSnapshotData;
};

const RISK_ASSESSMENT_FIELDS = `
    generatedAt
    scopeLabel
    overallRiskScore
    posture
    headline
    summary
    metrics {
      totalResources
      totalResourceGroups
      totalFindings
      criticalFindings
      highFindings
      activeAlerts
      unhealthyAssessments
      internetExposedResources
      publicAccessResources
      legacyTlsResources
      tagCoveragePercent
      untaggedResources
      secureScorePercent
      remediationCoveragePercent
      remediationResearchRequiredCount
      remediationHighPriorityCount
      overallSreScore
      diagnosticCoveragePercent
      discoveryRuns7d
      failedDiscoveryRuns7d
      attackSurfaceRisk
      securityControlRisk
      operationalRisk
      governanceRisk
    }
    findings {
      id
      severity
      category
      title
      summary
      impact
      evidence
    }
    recommendations {
      id
      priority
      title
      detail
    }
`;

const RISK_ASSESSMENT_SNAPSHOT_FIELDS = `
    id
    createdAt
    generatedAt
    scopeLabel
    narrativeStatus
    narrativeError
    llmProvider
    llmModel
    assessment {
${RISK_ASSESSMENT_FIELDS}
    }
    narrative {
      executiveSummary
      analystNotes
      priorityFocus
      disclaimer
      generatedAt
    }
`;

export const RISK_ASSESSMENT_QUERY = `
query RiskAssessment($subscriptionId: String) {
  riskAssessment(subscriptionId: $subscriptionId) {
${RISK_ASSESSMENT_FIELDS}
  }
}
`;

export const RISK_ASSESSMENT_PAGE_QUERY = `
query RiskAssessmentPage($subscriptionId: String) {
  riskAssessment(subscriptionId: $subscriptionId) {
${RISK_ASSESSMENT_FIELDS}
  }
  latestRiskAssessmentSnapshot(subscriptionId: $subscriptionId) {
${RISK_ASSESSMENT_SNAPSHOT_FIELDS}
  }
}
`;

export const GENERATE_RISK_ASSESSMENT_MUTATION = `
mutation GenerateRiskAssessment($subscriptionId: String) {
  generateRiskAssessment(subscriptionId: $subscriptionId) {
${RISK_ASSESSMENT_SNAPSHOT_FIELDS}
  }
}
`;
