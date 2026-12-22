export type DiscoveryJob = {
  jobId: string;
  tenantId: string;
  subscriptionId: string;
  correlationId: string;
  scheduledAt: string;
  provider?: "azure" | "cloudflare";
  accountId?: string;
};

export type CostImportJob = {
  jobId: string;
  subscriptionId: string;
  date: string;
  exportPath: string;
  correlationId: string;
};

export type CatalogResource = {
  id: string;
  tenantId: string;
  subscriptionId: string;
  resourceGroup?: string;
  type: string;
  name: string;
  location: string;
  tags: Record<string, string>;
  propertiesHash: string;
  firstSeenAt: string;
  lastSeenAt: string;
  isDeleted: boolean;
};

export type RelationshipEdgeType =
  | "CONTAINS"
  | "LOCATED_IN"
  | "TAGGED_WITH"
  | "REFERENCES"
  | "CONNECTED_TO"
  | "COST_FOR_DAY"
  | "CHILD_OF";

export type TopologyEdge = {
  id: string;
  from: string;
  to: string;
  type: RelationshipEdgeType;
  attributes?: Record<string, string | number | boolean>;
};

export type CostFactDaily = {
  date: string;
  subscriptionId: string;
  resourceId: string | null;
  resourceType: string | null;
  resourceGroup: string | null;
  serviceName: string;
  meterCategory: string;
  meterName: string;
  currency: string;
  actualCost: number;
  amortizedCost: number;
  location: string | null;
  tags: Record<string, string>;
};

export type AppRole = "viewer" | "analyst" | "admin";

export type GraphNode = {
  id: string;
  label: string;
  type: string;
  properties: Record<string, unknown>;
};

export type GraphSubgraph = {
  nodes: GraphNode[];
  edges: TopologyEdge[];
};

export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "dead-lettered";

export type SecuritySeverity = "Critical" | "High" | "Medium" | "Low" | "Informational" | "Unknown";

export type SecurityFindingCategory =
  | "Assessment"
  | "Alert"
  | "NetworkExposure"
  | "PublicAccess"
  | "LegacyTls"
  | "AppConfig";

export type SecurityFinding = {
  id: string;
  subscriptionId: string;
  resourceId: string | null;
  resourceGroup: string | null;
  resourceName: string | null;
  category: SecurityFindingCategory;
  source: string;
  severity: SecuritySeverity;
  status: string;
  title: string;
  description: string | null;
  recommendation: string | null;
  metadata: Record<string, unknown>;
  observedAt: string;
};

export type SecurityScore = {
  subscriptionId: string;
  source: string;
  currentScore: number;
  maxScore: number;
  percentage: number | null;
  observedAt: string;
};

export type RemediationPriority = "High" | "Medium" | "Low";

export type RemediationDisposition = "Ready" | "ResearchRequired";

export type SecurityRemediationItem = {
  id: string;
  findingId: string;
  subscriptionId: string;
  resourceId: string | null;
  resourceGroup: string | null;
  resourceName: string | null;
  resourceType: string | null;
  category: SecurityFindingCategory;
  severity: SecuritySeverity;
  priority: RemediationPriority;
  disposition: RemediationDisposition;
  title: string;
  summary: string;
  rationale: string;
  recommendation: string | null;
  playbookSlug: string;
  azCliSteps: string[];
  validationSteps: string[];
};

export * from "./providers/index.js";
export * from "./investigations/index.js";
export * from "./events.js";
export * from "./preparedness.js";
