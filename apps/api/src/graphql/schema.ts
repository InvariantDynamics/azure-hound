export const gqlSchema = `
  scalar DateTime

  type Query {
    resources(filter: ResourceFilter, page: Int = 1, pageSize: Int = 50): ResourceConnection!
    resource(id: ID!): ResourceDetails
    graph(rootId: ID!, depth: Int = 2, edgeTypes: [String!]): GraphSubgraph!
    costRollup(range: DateRangeInput!, groupBy: String!): CostSeries!
    tagCoverage(scope: TagCoverageScopeInput!, range: DateRangeInput!): TagCoverageReport!
    jobRuns(type: String, status: String, limit: Int = 100): JobRunConnection!
  }

  type Mutation {
    runDiscovery(subscriptionIds: [String!]): JobRunConnection!
    runCost(date: String!, subscriptionIds: [String!]): JobRunConnection!
  }

  input ResourceFilter {
    subscriptionId: String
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

  input TagCoverageScopeInput {
    subscriptionId: String
    tagKey: String
  }

  type ResourceConnection {
    items: [Resource!]!
    page: Int!
    pageSize: Int!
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

  type GraphSubgraph {
    nodes: [GraphNode!]!
    edges: [GraphEdge!]!
  }

  type GraphNode {
    id: ID!
    label: String!
    type: String!
    properties: String!
  }

  type GraphEdge {
    id: ID!
    from: ID!
    to: ID!
    type: String!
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
