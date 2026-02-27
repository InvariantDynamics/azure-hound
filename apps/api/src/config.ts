import "dotenv/config";

export type ApiConfig = {
  port: number;
  host: string;
  redisUrl: string;
  serviceBusConnectionString?: string;
  discoveryQueue: string;
  costQueue: string;
  tenantId?: string;
  cosmos?: {
    endpoint: string;
    database: string;
    graph: string;
    key: string;
  };
};

export function loadConfig(): ApiConfig {
  const cosmosEndpoint = process.env.COSMOS_GREMLIN_ENDPOINT;
  const cosmosKey = process.env.COSMOS_GREMLIN_KEY;
  const cosmosDatabase = process.env.COSMOS_GREMLIN_DATABASE;
  const cosmosGraph = process.env.COSMOS_GREMLIN_GRAPH;

  return {
    port: Number(process.env.PORT ?? 4000),
    host: process.env.HOST ?? "0.0.0.0",
    redisUrl: process.env.REDIS_URL ?? "redis://localhost:6379",
    serviceBusConnectionString: process.env.SERVICE_BUS_CONNECTION_STRING,
    discoveryQueue: process.env.SERVICE_BUS_DISCOVERY_QUEUE ?? "inventory-discovery",
    costQueue: process.env.SERVICE_BUS_COST_QUEUE ?? "inventory-cost",
    tenantId: process.env.AZURE_TENANT_ID,
    cosmos:
      cosmosEndpoint && cosmosKey && cosmosDatabase && cosmosGraph
        ? {
            endpoint: cosmosEndpoint,
            key: cosmosKey,
            database: cosmosDatabase,
            graph: cosmosGraph,
          }
        : undefined,
  };
}
