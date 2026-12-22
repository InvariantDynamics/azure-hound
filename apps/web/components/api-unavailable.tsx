import Link from "next/link";

type ApiUnavailableProps = {
  page?: string;
  error?: string;
};

export function ApiUnavailable({ page, error }: ApiUnavailableProps) {
  return (
    <div className="grid" style={{ gap: 18 }}>
      <div className="alert alert-warning">
        <strong>API backend not connected</strong> — This page requires the Fastify + GraphQL API (port 4000) and a PostgreSQL database. Configure the required environment variables and start the backend to see live data.
      </div>

      <div className="card card-high">
        <h2>Backend Required</h2>
        <p>
          The <strong>{page ?? "data"}</strong> page pulls live data from the API backend. Until connected, you can browse the pages below that work without a backend.
        </p>
        <div className="btn-group" style={{ marginTop: 8 }}>
          <Link href="/risk" className="btn btn-primary">Risk Assessment →</Link>
          <Link href="/reports" className="btn btn-ghost">Reports Hub →</Link>
        </div>
      </div>

      <div className="grid three">
        <div className="card">
          <h3>What you need</h3>
          <div className="kv" style={{ lineHeight: 2.2 }}>
            <div>✓ PostgreSQL database</div>
            <div>✓ Redis instance</div>
            <div>✓ <code>DATABASE_URL</code> secret</div>
            <div>✓ <code>REDIS_URL</code> secret</div>
            <div>✓ <code>AUTH_MODE=header</code> (dev) or Azure Entra config</div>
          </div>
        </div>
        <div className="card">
          <h3>Always available now</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 4 }}>
            <Link href="/risk" className="btn btn-ghost">Critical Risk Assessment</Link>
            <Link href="/reports" className="btn btn-ghost">Reports &amp; Exports</Link>
            <Link href="/api/reports/risk?format=md" className="btn btn-ghost">Download Risk Report (MD)</Link>
            <Link href="/api/reports/risk?format=csv" className="btn btn-ghost">Download Risk Report (CSV)</Link>
          </div>
        </div>
        <div className="card">
          <h3>Error detail</h3>
          <pre className="code-block" style={{ fontSize: 11, marginTop: 4 }}>
            {error ?? "fetch failed: ECONNREFUSED 127.0.0.1:4000"}
          </pre>
        </div>
      </div>
    </div>
  );
}
