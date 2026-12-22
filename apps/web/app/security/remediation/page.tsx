import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { graphQL, isBackendUnavailable } from "../../../lib/api";
import { ExportButton } from "../../../components/export-button";
import { getDemoRemediationData } from "../../../lib/demo-mode";
import { buildPathWithQuery } from "../../../lib/url";

type SearchParams = {
  subscriptionId?: string;
  severity?: string;
  category?: string;
  search?: string;
};

type RemediationPageQuery = {
  securityRemediations: {
    totalCount: number;
    readyCount: number;
    researchRequiredCount: number;
    highPriorityCount: number;
    items: Array<{
      id: string;
      findingId: string;
      subscriptionId: string;
      resourceId?: string | null;
      resourceGroup?: string | null;
      resourceName?: string | null;
      resourceType?: string | null;
      category: string;
      severity: string;
      priority: string;
      disposition: string;
      title: string;
      summary: string;
      rationale: string;
      recommendation?: string | null;
      playbookSlug: string;
      azCliSteps: string[];
      validationSteps: string[];
    }>;
  };
};

const QUERY = `
query SecurityRemediationPage($filter: SecurityFindingFilter, $limit: Int) {
  securityRemediations(filter: $filter, limit: $limit) {
    totalCount readyCount researchRequiredCount highPriorityCount
    items {
      id findingId subscriptionId resourceId resourceGroup resourceName resourceType
      category severity priority disposition title summary rationale recommendation
      playbookSlug azCliSteps validationSteps
    }
  }
}
`;

export default async function SecurityRemediationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const filter = {
    subscriptionId: params.subscriptionId,
    severity: params.severity,
    category: params.category,
    search: params.search,
  };

  let data: RemediationPageQuery;
  let isDemo = false;
  try {
    data = await graphQL<RemediationPageQuery>(QUERY, { filter, limit: 500 });
  } catch (error) {
    if (!isBackendUnavailable(error)) throw error;
    data = getDemoRemediationData(filter);
    isDemo = true;
  }
  const latestBundle = await loadLatestRemediationBundle();
  const rem = data.securityRemediations;

  const readyPct = rem.totalCount > 0 ? (rem.readyCount / rem.totalCount) * 100 : 0;

  const activeFilters = Object.entries(filter).filter(([, v]) => Boolean(v));
  const exportCsvHref = buildPathWithQuery("/api/reports/remediation", {
    subscriptionId: params.subscriptionId,
    severity: params.severity,
    category: params.category,
    search: params.search,
    format: "csv",
  });
  const exportMdHref = buildPathWithQuery("/api/reports/remediation", {
    subscriptionId: params.subscriptionId,
    severity: params.severity,
    category: params.category,
    search: params.search,
    format: "md",
  });

  return (
    <div className="grid" style={{ gap: 18 }}>
      {isDemo && (
        <div className="alert alert-warning">
          <strong>Demo Mode</strong> — API backend not connected. Showing representative sample data so you can preview the UI. Connect the backend to see your live remediation queue.
        </div>
      )}
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Remediation Queue</h1>
          <p className="page-subtitle">
            Prioritized remediation items from current security findings. CLI playbooks for ready items.
          </p>
        </div>
        <div className="btn-group">
          <Link href="/security" className="btn btn-ghost">← Security Findings</Link>
          <ExportButton href={exportCsvHref} label="Export CSV" />
          <ExportButton href={exportMdHref} label="Export MD" />
        </div>
      </div>

      {activeFilters.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span className="kv">Active filters:</span>
          {activeFilters.map(([key, value]) => (
            <span key={key} className="tag">{key}:{value}</span>
          ))}
          <Link href="/security/remediation" className="btn btn-ghost btn-sm">Clear all</Link>
        </div>
      )}

      <div className="grid four">
        <div className="card">
          <h3>Total Items</h3>
          <p className="metric">{rem.totalCount}</p>
        </div>
        <div className="card card-success">
          <h3>Ready</h3>
          <p className="metric metric-low">{rem.readyCount}</p>
          <p className="kv">CLI playbooks available</p>
        </div>
        <div className="card">
          <h3>Research Required</h3>
          <p className="metric metric-medium">{rem.researchRequiredCount}</p>
          <p className="kv">Manual investigation needed</p>
        </div>
        <div className={`card ${rem.highPriorityCount > 0 ? "card-critical" : ""}`}>
          <h3>High Priority</h3>
          <p className={`metric ${rem.highPriorityCount > 0 ? "metric-critical" : ""}`}>
            {rem.highPriorityCount}
          </p>
          <p className="kv">Includes all research items</p>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <h3>Playbook Coverage</h3>
          <p style={{ margin: "0 0 8px" }}>
            <strong style={{ color: "var(--low)" }}>{readyPct.toFixed(0)}%</strong> of items have deterministic CLI playbooks ready.
          </p>
          <div className="score-bar-track">
            <div
              className="score-bar-fill score-bar-low"
              style={{ width: `${readyPct}%` }}
            />
          </div>
        </div>
        <div className="card">
          <h3>Latest Local Export</h3>
          {latestBundle ? (
            <div className="kv" style={{ lineHeight: 2 }}>
              <div>{latestBundle.directory}</div>
              <div>CSV: {latestBundle.csvPath}</div>
              <div>README: {latestBundle.summaryPath}</div>
              <div>Playbooks: {latestBundle.playbookDirectory}</div>
            </div>
          ) : (
            <p className="kv">No local export bundle found. Run <code>make remediation-export</code> to generate one.</p>
          )}
        </div>
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <h3 style={{ margin: 0 }}>Remediation Items</h3>
          <div style={{ display: "flex", gap: 6 }}>
            {(["critical", "high", "medium", "low"] as const).map((sev) => (
              <Link key={sev} href={`/security/remediation?severity=${sev}`} className="btn btn-ghost btn-sm">
                <span className={`severity severity-${sev}`}>{sev}</span>
              </Link>
            ))}
            {params.severity && (
              <Link href="/security/remediation" className="btn btn-ghost btn-sm">Clear</Link>
            )}
          </div>
        </div>
        {isDemo && (
          <p className="kv" style={{ marginBottom: 12 }}>
            Showing {rem.totalCount} sample remediation items scoped to the current demo filters.
          </p>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Priority</th>
                <th>Disposition</th>
                <th>Item</th>
                <th>Resource</th>
                <th>CLI Preview</th>
              </tr>
            </thead>
            <tbody>
              {rem.items.map((item, index) => (
                <tr key={item.id}>
                  <td>
                    <span className={`severity severity-${item.priority.toLowerCase()}`}>
                      {item.priority}
                    </span>
                  </td>
                  <td>
                    <span className="tag">{item.disposition}</span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: 13, color: "var(--ink-strong)", marginBottom: 2 }}>
                      {item.title}
                    </div>
                    <div className="kv">{item.category} · {item.severity} · {item.subscriptionId}</div>
                    <div className="kv" style={{ marginTop: 2, color: "var(--muted-light)" }}>{item.summary}</div>
                    {item.resourceId && (
                      <Link href={`/resource/${encodeURIComponent(item.resourceId)}`} style={{ fontSize: 12 }}>
                        Open resource →
                      </Link>
                    )}
                  </td>
                  <td>
                    <div style={{ fontSize: 13 }}>{item.resourceName ?? "—"}</div>
                    <div className="kv">{item.resourceGroup ?? "—"}</div>
                    <div className="kv">{item.resourceType ?? "—"}</div>
                  </td>
                  <td>
                    <div className="kv" style={{ marginBottom: 6 }}>
                      {String(index + 1).padStart(3, "0")}-{item.playbookSlug}.md
                    </div>
                    <pre className="code-block">{item.azCliSteps.slice(0, 3).join("\n") || "Research required"}</pre>
                  </td>
                </tr>
              ))}
              {rem.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="empty-state">No remediation items found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

async function loadLatestRemediationBundle(): Promise<{
  directory: string;
  csvPath: string;
  summaryPath: string;
  playbookDirectory: string;
} | null> {
  const auditOutput = findAuditOutputRoot(process.cwd());
  if (!auditOutput) return null;

  const entries = await readdir(auditOutput, { withFileTypes: true });
  const bundles = entries
    .filter((e) => e.isDirectory() && e.name.startsWith("security-remediation-"))
    .map((e) => e.name)
    .sort()
    .reverse();

  const latest = bundles[0];
  if (!latest) return null;

  const directory = path.join(auditOutput, latest);
  return {
    directory,
    csvPath: path.join(directory, "remediation-list.csv"),
    summaryPath: path.join(directory, "README.md"),
    playbookDirectory: path.join(directory, "playbooks"),
  };
}

function findAuditOutputRoot(start: string): string | null {
  let current = start;
  while (true) {
    const candidate = path.join(current, "audit-output");
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}
