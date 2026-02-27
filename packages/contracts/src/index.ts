export type DiscoveryJob = {
  jobId: string;
  tenantId: string;
  subscriptionId: string;
  correlationId: string;
  scheduledAt: string;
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
