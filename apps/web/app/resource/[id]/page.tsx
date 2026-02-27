import { graphQL } from "../../../lib/api";

type ResourceQuery = {
  resource: {
    id: string;
    name: string;
    type: string;
    location: string;
    subscriptionId: string;
    resourceGroup?: string;
    properties: string;
    tags: Array<{ key: string; value: string }>;
    costSeries: Array<{ date: string; actualCost: number; amortizedCost: number; currency: string }>;
  } | null;
};

const QUERY = `
query Resource($id: ID!) {
  resource(id: $id) {
    id
    name
    type
    location
    subscriptionId
    resourceGroup
    properties
    tags { key value }
    costSeries {
      date
      actualCost
      amortizedCost
      currency
    }
  }
}
`;

export default async function ResourceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const decoded = decodeURIComponent(id);
  const data = await graphQL<ResourceQuery>(QUERY, { id: decoded });

  if (!data.resource) {
    return (
      <div className="card">
        <h2>Resource Not Found</h2>
        <p>{decoded}</p>
      </div>
    );
  }

  const totalActual = data.resource.costSeries.reduce((sum, row) => sum + row.actualCost, 0);
  const totalAmortized = data.resource.costSeries.reduce((sum, row) => sum + row.amortizedCost, 0);

  return (
    <div className="grid" style={{ gap: 16 }}>
      <div className="card">
        <h2>{data.resource.name}</h2>
        <p>{data.resource.type}</p>
        <p className="kv">{data.resource.id}</p>
        <div>
          {data.resource.tags.map((tag) => (
            <span className="tag" key={tag.key}>
              {tag.key}:{tag.value}
            </span>
          ))}
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <h3>Cost (Last 90 Days)</h3>
          <p className="metric">${totalActual.toFixed(2)} actual</p>
          <p className="metric">${totalAmortized.toFixed(2)} amortized</p>
        </div>
        <div className="card">
          <h3>Placement</h3>
          <p>Subscription: {data.resource.subscriptionId}</p>
          <p>Resource Group: {data.resource.resourceGroup ?? "-"}</p>
          <p>Location: {data.resource.location}</p>
        </div>
      </div>

      <div className="card">
        <h3>Properties</h3>
        <pre className="kv" style={{ overflowX: "auto", whiteSpace: "pre-wrap" }}>
          {data.resource.properties}
        </pre>
      </div>
    </div>
  );
}
