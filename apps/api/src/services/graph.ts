import { CosmosGremlinStore, InMemoryGraphStore, type GraphStore } from "@azure-inventory/core";

export function createGraphStore(config: {
  endpoint?: string;
  database?: string;
  graph?: string;
  key?: string;
}): GraphStore {
  if (config.endpoint && config.database && config.graph && config.key) {
    return new CosmosGremlinStore({
      endpoint: config.endpoint,
      database: config.database,
      graph: config.graph,
      key: config.key,
    });
  }

  return new InMemoryGraphStore();
}
