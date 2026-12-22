import Link from "next/link";
import { graphQL, isBackendUnavailable } from "../../../lib/api";
import { ApiUnavailable } from "../../../components/api-unavailable";
import { getDemoResourceDetails } from "../../../lib/demo-mode";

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
    firstSeenAt: string;
    lastSeenAt: string;
  } | null;
};

const QUERY = `
query Resource($id: ID!) {
  resource(id: $id) {
    id name type location subscriptionId resourceGroup
    properties firstSeenAt lastSeenAt
    tags { key value }
  }
}
`;

export default async function ResourceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const decoded = decodeURIComponent(id);
  let data: ResourceQuery;
  let isDemo = false;
  try {
    data = await graphQL<ResourceQuery>(QUERY, { id: decoded });
  } catch (err) {
    if (!isBackendUnavailable(err)) throw err;

    const demoResource = getDemoResourceDetails(decoded);
    if (!demoResource) {
      return <ApiUnavailable page="Resource Detail" error={err instanceof Error ? err.message : undefined} />;
    }

    data = { resource: demoResource };
    isDemo = true;
  }

  if (!data.resource) {
    return (
      <div className="grid" style={{ gap: 16 }}>
        <div>
          <Link href="/catalog" className="btn btn-ghost btn-sm">← Back to Inventory</Link>
        </div>
        <div className="card card-critical">
          <h2>Resource Not Found</h2>
          <p className="kv" style={{ marginTop: 8 }}>{decoded}</p>
        </div>
      </div>
    );
  }

  const r = data.resource;
  const shortType = r.type.split("/").pop() ?? r.type;

  let parsedProps: Record<string, unknown> | null = null;
  try {
    parsedProps = JSON.parse(r.properties);
  } catch {
    parsedProps = null;
  }

  return (
    <div className="grid" style={{ gap: 16 }}>
      {isDemo && (
        <div className="alert alert-warning">
          <strong>Demo Mode</strong> — API backend not connected. This resource view is built from representative sample data.
        </div>
      )}
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <Link href="/catalog" className="btn btn-ghost btn-sm">← Inventory</Link>
        <span className="tag">{shortType}</span>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>{r.name}</h2>
            <p className="kv" style={{ margin: 0 }}>{r.id}</p>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {r.tags.map((tag) => (
              <span className="tag" key={tag.key}>{tag.key}:{tag.value}</span>
            ))}
            {r.tags.length === 0 && <span className="kv">No tags</span>}
          </div>
        </div>
      </div>

      <div className="grid three">
        <div className="card">
          <h3>Subscription</h3>
          <p className="kv" style={{ margin: 0, wordBreak: "break-all" }}>{r.subscriptionId}</p>
        </div>
        <div className="card">
          <h3>Resource Group</h3>
          <p style={{ margin: 0 }}>{r.resourceGroup ?? "—"}</p>
        </div>
        <div className="card">
          <h3>Location</h3>
          <p style={{ margin: 0 }}>{r.location}</p>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <h3>First Seen</h3>
          <p className="metric-sm" style={{ color: "var(--ink-strong)", fontFamily: "var(--font-mono), monospace", margin: 0 }}>
            {r.firstSeenAt?.slice(0, 19).replace("T", " ")}
          </p>
        </div>
        <div className="card">
          <h3>Last Seen</h3>
          <p className="metric-sm" style={{ color: "var(--ink-strong)", fontFamily: "var(--font-mono), monospace", margin: 0 }}>
            {r.lastSeenAt?.slice(0, 19).replace("T", " ")}
          </p>
        </div>
      </div>

      <div className="card">
        <h3>Properties</h3>
        {parsedProps ? (
          <div style={{ display: "grid", gap: 6, marginTop: 4 }}>
            {Object.entries(parsedProps)
              .filter(([, v]) => v !== null && v !== undefined && v !== "")
              .map(([key, value]) => (
                <div
                  key={key}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "200px 1fr",
                    gap: 8,
                    padding: "6px 8px",
                    background: "var(--bg-elevated)",
                    borderRadius: "var(--radius-sm)",
                    fontSize: 13,
                  }}
                >
                  <span className="kv">{key}</span>
                  <span style={{ color: "var(--ink)", wordBreak: "break-all" }}>
                    {typeof value === "object" ? JSON.stringify(value) : String(value)}
                  </span>
                </div>
              ))}
          </div>
        ) : (
          <pre className="code-block">{r.properties}</pre>
        )}
      </div>
    </div>
  );
}
