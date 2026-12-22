import { graphQL, isBackendUnavailable } from "../../lib/api";
import { getDemoRunsData } from "../../lib/demo-mode";

type JobsQuery = {
  jobRuns: {
    items: Array<{
      id: string;
      type: string;
      status: string;
      subscriptionId?: string;
      scheduledAt: string;
      startedAt?: string;
      completedAt?: string;
      errorMessage?: string;
    }>;
  };
};

const JOBS_QUERY = `
query Jobs($limit: Int) {
  jobRuns(limit: $limit) {
    items {
      id type status subscriptionId
      scheduledAt startedAt completedAt errorMessage
    }
  }
}
`;

function statusBadge(status: string) {
  if (status === "succeeded") return "severity-low";
  if (status === "running")   return "severity-informational";
  if (["failed", "dead-lettered"].includes(status)) return "severity-critical";
  return "tag";
}

export default async function RunsPage() {
  let data: JobsQuery;
  let isDemo = false;
  try {
    data = await graphQL<JobsQuery>(JOBS_QUERY, { limit: 200 });
  } catch (error) {
    if (!isBackendUnavailable(error)) throw error;
    data = getDemoRunsData();
    isDemo = true;
  }

  const items = data.jobRuns.items;
  const total = items.length;
  const succeeded = items.filter((j) => j.status === "succeeded").length;
  const failed = items.filter((j) => ["failed", "dead-lettered"].includes(j.status)).length;
  const running = items.filter((j) => j.status === "running").length;
  const latestRun = items[0];

  return (
    <div className="grid" style={{ gap: 18 }}>
      {isDemo && (
        <div className="alert alert-warning">
          <strong>Demo Mode</strong> — API backend not connected. Showing representative sample data so you can preview the UI. Connect the backend to see your live run history.
        </div>
      )}
      <div>
        <h1 className="page-title">Inventory Runs</h1>
        <p className="page-subtitle">
          Recent toolset executions for inventory, security, and cost collection.
          Inspect run health before trusting downstream reports or exports.
        </p>
      </div>

      <div className="grid four">
        <div className="card">
          <h3>Total Runs</h3>
          <p className="metric">{total}</p>
        </div>
        <div className={`card ${succeeded === total && total > 0 ? "card-success" : ""}`}>
          <h3>Succeeded</h3>
          <p className="metric metric-low">{succeeded}</p>
        </div>
        <div className={`card ${failed > 0 ? "card-critical" : ""}`}>
          <h3>Failed</h3>
          <p className={`metric ${failed > 0 ? "metric-critical" : "metric-low"}`}>{failed}</p>
        </div>
        <div className="card">
          <h3>Running</h3>
          <p className="metric metric-brand">{running}</p>
        </div>
      </div>

      {latestRun && (
        <div className="card card-brand">
          <h3>Latest Run</h3>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <span className={`severity ${statusBadge(latestRun.status)}`}>{latestRun.status}</span>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{latestRun.type}</span>
            <span className="kv">{latestRun.scheduledAt?.slice(0, 19).replace("T", " ")}</span>
            {latestRun.subscriptionId && <span className="tag">{latestRun.subscriptionId}</span>}
          </div>
        </div>
      )}

      <div className="card">
        <h3>Run Log</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Type</th>
                <th>Status</th>
                <th>Subscription</th>
                <th>Scheduled</th>
                <th>Started</th>
                <th>Completed</th>
                <th>Error</th>
              </tr>
            </thead>
            <tbody>
              {items.map((job) => (
                <tr key={job.id}>
                  <td className="kv" style={{ fontSize: 11 }}>{job.id.slice(0, 8)}…</td>
                  <td><span className="tag">{job.type}</span></td>
                  <td>
                    <span className={`severity ${statusBadge(job.status)}`}>{job.status}</span>
                  </td>
                  <td className="kv">{job.subscriptionId ?? "—"}</td>
                  <td className="kv">{job.scheduledAt?.slice(0, 19).replace("T", " ")}</td>
                  <td className="kv">{job.startedAt?.slice(0, 19).replace("T", " ") ?? "—"}</td>
                  <td className="kv">{job.completedAt?.slice(0, 19).replace("T", " ") ?? "—"}</td>
                  <td style={{ maxWidth: 200, fontSize: 12, color: "var(--critical)" }}>
                    {job.errorMessage ?? "—"}
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={8} className="empty-state">No runs recorded</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
