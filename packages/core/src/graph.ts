import type { GraphSubgraph, TopologyEdge } from "@azure-inventory/contracts";
import gremlin from "gremlin";

const __ = gremlin.process.statics;
const { t } = gremlin.process;

export type GraphUpsertNode = {
  id: string;
  label: string;
  properties: Record<string, unknown>;
};

export interface GraphStore {
  upsertNodes(nodes: GraphUpsertNode[]): Promise<void>;
  upsertEdges(edges: TopologyEdge[]): Promise<void>;
  getSubgraph(rootId: string, depth: number, edgeTypes?: string[]): Promise<GraphSubgraph>;
}

export class InMemoryGraphStore implements GraphStore {
  private readonly nodes = new Map<string, GraphUpsertNode>();
  private readonly edges = new Map<string, TopologyEdge>();

  async upsertNodes(nodes: GraphUpsertNode[]): Promise<void> {
    for (const node of nodes) {
      this.nodes.set(node.id, node);
    }
  }

  async upsertEdges(edges: TopologyEdge[]): Promise<void> {
    for (const edge of edges) {
      this.edges.set(edge.id, edge);
    }
  }

  async getSubgraph(rootId: string, depth: number, edgeTypes?: string[]): Promise<GraphSubgraph> {
    const normalizedDepth = Math.max(depth, 1);
    const discoveredNodes = new Set<string>([rootId]);
    const discoveredEdges: TopologyEdge[] = [];

    for (let i = 0; i < normalizedDepth; i += 1) {
      for (const edge of this.edges.values()) {
        if (!discoveredNodes.has(edge.from) && !discoveredNodes.has(edge.to)) {
          continue;
        }

        if (edgeTypes && edgeTypes.length > 0 && !edgeTypes.includes(edge.type)) {
          continue;
        }

        discoveredNodes.add(edge.from);
        discoveredNodes.add(edge.to);
        discoveredEdges.push(edge);
      }
    }

    return {
      nodes: [...discoveredNodes]
        .map((id) => this.nodes.get(id))
        .filter((node): node is GraphUpsertNode => Boolean(node))
        .map((node) => ({
          id: node.id,
          label: node.properties.name ? String(node.properties.name) : node.id,
          type: node.label,
          properties: node.properties,
        })),
      edges: discoveredEdges,
    };
  }
}

export class CosmosGremlinStore implements GraphStore {
  private readonly g;
  private readonly connection: any;

  constructor(params: { endpoint: string; database: string; graph: string; key: string }) {
    const { endpoint, database, graph, key } = params;
    const wsEndpoint = endpoint.replace(/^https/i, "wss");
    const url = `${wsEndpoint}:443/`;

    this.connection = new gremlin.driver.DriverRemoteConnection(url, {
      mimeType: "application/vnd.gremlin-v2.0+json",
      pingEnabled: true,
      headers: {
        Authorization: `Basic ${Buffer.from(`/dbs/${database}/colls/${graph}:${key}`).toString("base64")}`,
      },
      traversalsource: "g",
    });

    this.g = gremlin.structure.Graph.prototype.traversal().withRemote(this.connection);
  }

  async upsertNodes(nodes: GraphUpsertNode[]): Promise<void> {
    for (const node of nodes) {
      const traversal = this.g.V(node.id).fold().coalesce(
        __.unfold(),
        __.addV(node.label).property(t.id, node.id),
      );

      let current = traversal;
      for (const [key, value] of Object.entries(node.properties)) {
        current = current.property(key, sanitizeProperty(value));
      }

      await current.iterate();
    }
  }

  async upsertEdges(edges: TopologyEdge[]): Promise<void> {
    for (const edge of edges) {
      const traversal = this.g
        .V(edge.from)
        .as("from")
        .V(edge.to)
        .as("to")
        .coalesce(
          __.select("from").outE(edge.type).where(__.inV().hasId(edge.to)),
          __.addE(edge.type).from_("from").to("to").property("id", edge.id),
        );

      let current = traversal;
      for (const [key, value] of Object.entries(edge.attributes ?? {})) {
        current = current.property(key, sanitizeProperty(value));
      }

      await current.iterate();
    }
  }

  async getSubgraph(rootId: string, depth: number, edgeTypes?: string[]): Promise<GraphSubgraph> {
    const labels = edgeTypes?.length ? edgeTypes : ["CONTAINS", "REFERENCES", "CONNECTED_TO", "TAGGED_WITH", "COST_FOR_DAY", "CHILD_OF", "LOCATED_IN"];
    const nodes = new Map<string, { id: string; label: string; type: string; properties: Record<string, unknown> }>();
    const edges: TopologyEdge[] = [];

    const traversed = await this.g
      .V(rootId)
      .repeat(__.bothE(...labels).otherV())
      .times(Math.max(depth, 1))
      .path()
      .toList();

    for (const path of traversed) {
      const objects = (path as { objects: unknown[] }).objects;
      for (let i = 0; i < objects.length; i += 1) {
        const item = objects[i] as Record<string, unknown>;
        if (item.label && item.id) {
          const properties = (item.properties as Record<string, unknown> | undefined) ?? {};
          const nameProp = (properties.name as Array<{ value?: unknown }> | undefined)?.[0]?.value;
          nodes.set(String(item.id), {
            id: String(item.id),
            label: String(nameProp ?? item.id),
            type: String(item.label),
            properties: simplifyGremlinProperties(properties),
          });
        }

        if (item.label && item.inV && item.outV) {
          const properties = (item.properties as Record<string, unknown> | undefined) ?? {};
          const edgeId = (properties.id as Array<{ value?: unknown }> | undefined)?.[0]?.value;
          edges.push({
            id: String(edgeId ?? `${item.outV}->${item.inV}:${item.label}`),
            from: String(item.outV),
            to: String(item.inV),
            type: String(item.label) as TopologyEdge["type"],
            attributes: simplifyGremlinProperties(properties) as Record<string, string | number | boolean>,
          });
        }
      }
    }

    return {
      nodes: [...nodes.values()],
      edges,
    };
  }

  async close(): Promise<void> {
    await this.connection.close();
  }
}

function sanitizeProperty(value: unknown): string | number | boolean {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  return JSON.stringify(value);
}

function simplifyGremlinProperties(properties: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!properties) {
    return {};
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (Array.isArray(value) && value.length > 0 && typeof value[0] === "object") {
      const entry = value[0] as Record<string, unknown>;
      result[key] = entry.value;
    } else {
      result[key] = value;
    }
  }
  return result;
}
