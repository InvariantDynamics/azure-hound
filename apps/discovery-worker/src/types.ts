export type DiscoveredResource = {
  id: string;
  name: string;
  type: string;
  location: string;
  subscriptionId: string;
  resourceGroup?: string;
  tags?: Record<string, unknown>;
  properties?: Record<string, unknown>;
};

export type DiscoveryContext = {
  tenantId: string;
  subscriptionId: string;
  observedAt: string;
};
