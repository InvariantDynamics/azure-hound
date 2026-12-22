export const gqlSchema = `
  scalar DateTime

  type Query {
    resources(filter: ResourceFilter, page: Int = 1, pageSize: Int = 50): ResourceConnection!
    resourceGroups(filter: ResourceFilter, page: Int = 1, pageSize: Int = 50): ResourceGroupConnection!
    resource(id: ID!): ResourceDetails
    costRollup(range: DateRangeInput!, groupBy: String!): CostSeries!
    sreOverview(subscriptionId: String): SreOverview!
    riskAssessment(subscriptionId: String): RiskAssessment!
    latestRiskAssessmentSnapshot(subscriptionId: String): RiskAssessmentSnapshot
    securityOverview(subscriptionId: String): SecurityOverview!
    securityFindings(filter: SecurityFindingFilter, limit: Int = 100): SecurityFindingConnection!
    securityRemediations(filter: SecurityFindingFilter, limit: Int = 500): SecurityRemediationConnection!
    tagCoverage(scope: TagCoverageScopeInput!, range: DateRangeInput!): TagCoverageReport!
    jobRuns(type: String, status: String, limit: Int = 100): JobRunConnection!
  }

  type Mutation {
    runDiscovery(subscriptionIds: [String!]): JobRunConnection!
    runCost(date: String!, subscriptionIds: [String!]): JobRunConnection!
    generateRiskAssessment(subscriptionId: String): RiskAssessmentSnapshot!
  }

  input ResourceFilter {
    subscriptionId: String
    resourceGroup: String
    resourceType: String
    location: String
    tagKey: String
    tagValue: String
    search: String
  }

  input DateRangeInput {
    startDate: String!
    endDate: String!
  }

  input SecurityFindingFilter {
    subscriptionId: String
    severity: String
    category: String
    source: String
    search: String
  }

  input TagCoverageScopeInput {
    subscriptionId: String
    tagKey: String
  }

  type ResourceConnection {
    items: [Resource!]!
    page: Int!
    pageSize: Int!
    totalCount: Int!
  }

  type ResourceGroupConnection {
    items: [ResourceGroupSummary!]!
    page: Int!
    pageSize: Int!
    totalCount: Int!
  }

  type ResourceGroupSummary {
    subscriptionId: String!
    resourceGroup: String!
    location: String
    resourceCount: Int!
  }

  type Resource {
    id: ID!
    tenantId: String!
    subscriptionId: String!
    resourceGroup: String
    type: String!
    name: String!
    location: String!
    tags: [TagPair!]!
    firstSeenAt: String!
    lastSeenAt: String!
    isDeleted: Boolean!
  }

  type ResourceDetails {
    id: ID!
    tenantId: String!
    subscriptionId: String!
    resourceGroup: String
    type: String!
    name: String!
    location: String!
    tags: [TagPair!]!
    properties: String!
    firstSeenAt: String!
    lastSeenAt: String!
    isDeleted: Boolean!
    costSeries: [CostPoint!]!
  }

  type TagPair {
    key: String!
    value: String!
  }

  type CostSeries {
    points: [CostSeriesPoint!]!
  }

  type CostSeriesPoint {
    date: String!
    groupValue: String!
    currency: String!
    actualCost: Float!
    amortizedCost: Float!
  }

  type CostPoint {
    date: String!
    currency: String!
    actualCost: Float!
    amortizedCost: Float!
  }

  type SreOverview {
    overallScore: Float!
    grade: String!
    summary: String!
    inventoryFreshnessScore: Float!
    observabilityFoundationScore: Float!
    alertingScore: Float!
    runHealthScore: Float!
    totalPrimaryResources: Int!
    monitoredResources: Int!
    diagnosticCoveragePercent: Float!
    logAnalyticsWorkspaces: Int!
    applicationInsightsComponents: Int!
    actionGroups: Int!
    metricAlerts: Int!
    queryAlerts: Int!
    dataCollectionRules: Int!
    latestDiscoveryAt: String
    discoveryRuns7d: Int!
    failedDiscoveryRuns7d: Int!
    recommendations: [SreRecommendation!]!
  }

  type SreRecommendation {
    priority: String!
    title: String!
    detail: String!
  }

  type RiskAssessment {
    generatedAt: String!
    scopeLabel: String!
    overallRiskScore: Float!
    posture: String!
    headline: String!
    summary: String!
    metrics: RiskAssessmentMetrics!
    findings: [RiskFinding!]!
    recommendations: [RiskRecommendation!]!
  }

  type RiskAssessmentSnapshot {
    id: ID!
    createdAt: String!
    generatedAt: String!
    scopeLabel: String!
    narrativeStatus: String!
    narrativeError: String
    llmProvider: String
    llmModel: String
    assessment: RiskAssessment!
    narrative: RiskAssessmentNarrative
  }

  type RiskAssessmentNarrative {
    executiveSummary: String!
    analystNotes: String!
    priorityFocus: [String!]!
    disclaimer: String!
    generatedAt: String!
  }

  type RiskAssessmentMetrics {
    totalResources: Int!
    totalResourceGroups: Int!
    totalFindings: Int!
    criticalFindings: Int!
    highFindings: Int!
    activeAlerts: Int!
    unhealthyAssessments: Int!
    internetExposedResources: Int!
    publicAccessResources: Int!
    legacyTlsResources: Int!
    tagCoveragePercent: Float!
    untaggedResources: Int!
    secureScorePercent: Float
    remediationCoveragePercent: Float!
    remediationResearchRequiredCount: Int!
    remediationHighPriorityCount: Int!
    overallSreScore: Float!
    diagnosticCoveragePercent: Float!
    discoveryRuns7d: Int!
    failedDiscoveryRuns7d: Int!
    attackSurfaceRisk: Float!
    securityControlRisk: Float!
    operationalRisk: Float!
    governanceRisk: Float!
  }

  type RiskFinding {
    id: String!
    severity: String!
    category: String!
    title: String!
    summary: String!
    impact: String!
    evidence: [String!]!
  }

  type RiskRecommendation {
    id: String!
    priority: String!
    title: String!
    detail: String!
  }

  type SecurityOverview {
    totalFindings: Int!
    criticalCount: Int!
    highCount: Int!
    mediumCount: Int!
    lowCount: Int!
    informationalCount: Int!
    activeAlerts: Int!
    unhealthyAssessments: Int!
    internetExposedResources: Int!
    publicAccessResources: Int!
    legacyTlsResources: Int!
    secureScorePercent: Float
    subscriptions: [SecuritySubscriptionSummary!]!
  }

  type SecuritySubscriptionSummary {
    subscriptionId: String!
    findingCount: Int!
    highOrCriticalCount: Int!
    activeAlerts: Int!
    secureScorePercent: Float
  }

  type SecurityFindingConnection {
    items: [SecurityFinding!]!
    totalCount: Int!
  }

  type SecurityRemediationConnection {
    items: [SecurityRemediation!]!
    totalCount: Int!
    readyCount: Int!
    researchRequiredCount: Int!
    highPriorityCount: Int!
  }

  type SecurityFinding {
    id: ID!
    subscriptionId: String!
    resourceId: String
    resourceGroup: String
    resourceName: String
    category: String!
    source: String!
    severity: String!
    status: String!
    title: String!
    description: String
    recommendation: String
    metadata: String!
    observedAt: String!
  }

  type SecurityRemediation {
    id: ID!
    findingId: ID!
    subscriptionId: String!
    resourceId: String
    resourceGroup: String
    resourceName: String
    resourceType: String
    category: String!
    severity: String!
    priority: String!
    disposition: String!
    title: String!
    summary: String!
    rationale: String!
    recommendation: String
    playbookSlug: String!
    azCliSteps: [String!]!
    validationSteps: [String!]!
  }

  type TagCoverageReport {
    totalResources: Int!
    taggedResources: Int!
    untaggedResources: Int!
    percentTagged: Float!
  }

  type JobRunConnection {
    items: [JobRun!]!
  }

  type JobRun {
    id: ID!
    type: String!
    status: String!
    tenantId: String
    subscriptionId: String
    correlationId: String!
    scheduledAt: String!
    startedAt: String
    completedAt: String
    errorMessage: String
  }
`;
