import { GraphCanvas } from "../../components/graph-canvas";
import { graphQL } from "../../lib/api";

type SearchParams = {
  rootId?: string;
  depth?: string;
};

type SeedQuery = {
  resources: {
    items: Array<{ id: string; name: string }>;
  };
};

type GraphQuery = {
  graph: {
    nodes: Array<{ id: string; label: string; type: string }>;
    edges: Array<{ id: string; from: string; to: string; type: string }>;
  };
};

const SEED_QUERY = `
query Seed {
  resources(page: 1, pageSize: 1) {
    items {
      id
      name
    }
  }
}
`;

const GRAPH_QUERY = `
query Graph($rootId: ID!, $depth: Int!, $edgeTypes: [String!]) {
  graph(rootId: $rootId, depth: $depth, edgeTypes: $edgeTypes) {
    nodes { id label type }
    edges { id from to type }
  }
}
`;

export default async function GraphPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  let rootId = params.rootId;

  if (!rootId) {
    const seed = await graphQL<SeedQuery>(SEED_QUERY);
    rootId = seed.resources.items[0]?.id;
  }

  if (!rootId) {
    return (
      <div className="card">
        <h2>Graph Explorer</h2>
        <p>No resources available yet. Run discovery first.</p>
      </div>
    );
  }

  const depth = Number(params.depth ?? 2);
  const data = await graphQL<GraphQuery>(GRAPH_QUERY, {
    rootId,
    depth,
    edgeTypes: ["CONTAINS", "REFERENCES", "CONNECTED_TO", "TAGGED_WITH", "CHILD_OF", "LOCATED_IN"],
  });

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="card">
        <h2>Topology Graph</h2>
        <p className="kv">Root: {rootId}</p>
        <p>
          Showing {data.graph.nodes.length} nodes and {data.graph.edges.length} edges.
        </p>
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <GraphCanvas nodes={data.graph.nodes} edges={data.graph.edges} />
      </div>
    </div>
  );
}
