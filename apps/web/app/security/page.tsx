import Link from "next/link";
import { graphQL, isBackendUnavailable } from "../../lib/api";
import { ExportButton } from "../../components/export-button";
import { ScoreBar } from "../../components/score-bar";
import { getDemoSecurityData } from "../../lib/demo-mode";
import { buildPathWithQuery } from "../../lib/url";

type SearchParams = {
  subscriptionId?: string;
  severity?: string;
  category?: string;
  search?: string;
};

type SecurityPageQuery = {
  securityOverview: {
    totalFindings: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    informationalCount: number;
    activeAlerts: number;
    unhealthyAssessments: number;
    internetExposedResources: number;
    publicAccessResources: number;
    legacyTlsResources: number;
    secureScorePercent?: number | null;
    subscriptions: Array<{
      subscriptionId: string;
      findingCount: number;
      highOrCriticalCount: number;
      activeAlerts: number;
      secureScorePercent?: number | null;
    }>;
  };
  securityFindings: {
    totalCount: number;
    items: Array<{
      id: string;
      subscriptionId: string;
      resourceId?: string | null;
      resourceGroup?: string | null;
      resourceName?: string | null;
      category: string;
      source: string;
      severity: string;
      status: string;
      title: string;
      description?: string | null;
      recommendation?: string | null;
      observedAt: string;
    }>;
  };
};

const QUERY = `
query SecurityPage($subscriptionId: String, $filter: SecurityFindingFilter, $limit: Int) {
  securityOverview(subscriptionId: $subscriptionId) {
    totalFindings criticalCount highCount mediumCount lowCount informationalCount
    activeAlerts unhealthyAssessments internetExposedResources publicAccessResources
    legacyTlsResources secureScorePercent
    subscriptions {
      subscriptionId findingCount highOrCriticalCount activeAlerts secureScorePercent
    }
  }
  securityFindings(filter: $filter, limit: $limit) {
    totalCount
    items {
      id subscriptionId resourceId resourceGroup resourceName
      category source severity status title description recommendation observedAt
    }
  }
}
`;

export default async function SecurityPage({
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

  let data: SecurityPageQuery;
  let isDemo = false;
  try {
    data = await graphQL<SecurityPageQuery>(QUERY, {
      subscriptionId: params.subscriptionId,
      filter,
      limit: 100,
    });
  } catch (error) {
    if (!isBackendUnavailable(error)) throw error;
    data = getDemoSecurityData(filter);
    isDemo = true;
  }

  const exportCsvHref = buildPathWithQuery("/api/reports/security", {
    subscriptionId: params.subscriptionId,
    severity: params.severity,
    category: params.category,
    search: params.search,
    format: "csv",
  });
  const exportMdHref = buildPathWithQuery("/api/reports/security", {
    subscriptionId: params.subscriptionId,
    severity: params.severity,
    category: params.category,
    search: params.search,
    format: "md",
  });

  const ov = data.securityOverview;
  const criticalHigh = ov.criticalCount + ov.highCount;
  const score = ov.secureScorePercent;

  const activeFilters = Object.entries(filter).filter(([, v]) => Boolean(v));

  return (
    <div className="grid" style={{ gap: 18 }}>
      {isDemo && (
        <div className="alert alert-warning">
          <strong>Demo Mode</strong> — API backend not connected. Showing representative sample data so you can preview the UI. Connect the backend to see your live security findings.
        </div>
      )}
      <div className="page-header-row">
        <div>
          <h1 className="page-title">Security Audit</h1>
          <p className="page-subtitle">
            Defender for Cloud findings and configuration exposures for the current Azure estate.
          </p>
        </div>
        <div className="btn-group">
          <Link href="/security/remediation" className="btn btn-ghost">Remediation Queue →</Link>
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
          <Link href="/security" className="btn btn-ghost btn-sm">Clear all</Link>
        </div>
      )}

      <div className="grid five">
        <div className={`card ${ov.criticalCount > 0 ? "card-critical" : ""}`}>
          <h3>Critical</h3>
          <p className="metric metric-critical">{ov.criticalCount}</p>
        </div>
        <div className={`card ${ov.highCount > 0 ? "card-high" : ""}`}>
          <h3>High</h3>
          <p className="metric" style={{ color: "var(--high)" }}>{ov.highCount}</p>
        </div>
        <div className="card">
          <h3>Medium</h3>
          <p className="metric metric-medium">{ov.mediumCount}</p>
        </div>
        <div className="card">
          <h3>Low</h3>
          <p className="metric metric-low">{ov.lowCount}</p>
        </div>
        <div className="card">
          <h3>Active Alerts</h3>
          <p className="metric metric-brand">{ov.activeAlerts}</p>
        </div>
      </div>

      <div className="grid three">
        <div className="card">
          <h3>Secure Score</h3>
          <p className="metric">
            {score == null ? "n/a" : `${score.toFixed(1)}%`}
          </p>
          {score != null && <ScoreBar value={score} />}
        </div>
        <div className="card">
          <h3>Internet Exposed</h3>
          <p className={`metric ${ov.internetExposedResources > 0 ? "metric-critical" : "metric-low"}`}>
            {ov.internetExposedResources}
          </p>
          <p className="kv">NSGs allowing 0.0.0.0/0 ingress</p>
        </div>
        <div className="card">
          <h3>Public Access</h3>
          <p className={`metric ${ov.publicAccessResources > 0 ? "metric-high" : "metric-low"}`}>
            {ov.publicAccessResources}
          </p>
          <p className="kv">Public network or anonymous blob</p>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <h3>Legacy TLS Exposure</h3>
          <p className={`metric ${ov.legacyTlsResources > 0 ? "metric-high" : "metric-low"}`}>
            {ov.legacyTlsResources}
          </p>
          <p className="kv">Resources permitting TLS 1.0/1.1</p>
        </div>
        <div className="card">
          <h3>Unhealthy Assessments</h3>
          <p className={`metric ${ov.unhealthyAssessments > 0 ? "metric-medium" : "metric-low"}`}>
            {ov.unhealthyAssessments}
          </p>
          <p className="kv">Failing Defender assessment controls</p>
        </div>
      </div>

      {ov.subscriptions.length > 0 && (
        <div className="card">
          <h3>Subscriptions</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subscription ID</th>
                  <th style={{ textAlign: "right" }}>Findings</th>
                  <th style={{ textAlign: "right" }}>High/Critical</th>
                  <th style={{ textAlign: "right" }}>Alerts</th>
                  <th>Secure Score</th>
                </tr>
              </thead>
              <tbody>
                {ov.subscriptions.map((sub) => (
                  <tr key={sub.subscriptionId}>
                    <td>
                      <Link href={`/security?subscriptionId=${encodeURIComponent(sub.subscriptionId)}`} className="kv">
                        {sub.subscriptionId}
                      </Link>
                    </td>
                    <td style={{ textAlign: "right" }}>{sub.findingCount}</td>
                    <td style={{ textAlign: "right" }}>
                      {sub.highOrCriticalCount > 0 ? (
                        <span className="severity severity-high">{sub.highOrCriticalCount}</span>
                      ) : (
                        <span className="kv">0</span>
                      )}
                    </td>
                    <td style={{ textAlign: "right" }}>{sub.activeAlerts}</td>
                    <td>
                      {sub.secureScorePercent == null
                        ? <span className="kv">n/a</span>
                        : (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ minWidth: 40, fontSize: 12 }}>{sub.secureScorePercent.toFixed(1)}%</span>
                            <div style={{ flex: 1 }}>
                              <ScoreBar value={sub.secureScorePercent} />
                            </div>
                          </div>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <h3 style={{ margin: 0 }}>Findings</h3>
          <span className="kv">{data.securityFindings.totalCount} {isDemo ? "sample" : "total"}</span>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
          {(["critical", "high", "medium", "low", "informational"] as const).map((sev) => (
            <Link
              key={sev}
              href={`/security?severity=${sev}${params.subscriptionId ? `&subscriptionId=${params.subscriptionId}` : ""}`}
              className="btn btn-ghost btn-sm"
            >
              <span className={`severity severity-${sev}`}>{sev}</span>
            </Link>
          ))}
          {params.severity && (
            <Link href={`/security${params.subscriptionId ? `?subscriptionId=${params.subscriptionId}` : ""}`} className="btn btn-ghost btn-sm">
              Clear filter
            </Link>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Severity</th>
                <th>Title</th>
                <th>Category</th>
                <th>Resource</th>
                <th>Group</th>
                <th>Recommendation</th>
              </tr>
            </thead>
            <tbody>
              {data.securityFindings.items.map((finding) => (
                <tr key={finding.id}>
                  <td>
                    <span className={`severity severity-${finding.severity.toLowerCase()}`}>
                      {finding.severity}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, fontSize: 13, color: "var(--ink-strong)" }}>
                      {finding.title}
                    </div>
                    <div className="kv">
                      {finding.source} · {finding.status} · {finding.observedAt.slice(0, 10)}
                    </div>
                    {finding.resourceId && (
                      <div>
                        <Link href={`/resource/${encodeURIComponent(finding.resourceId)}`} style={{ fontSize: 12 }}>
                          Open resource →
                        </Link>
                      </div>
                    )}
                  </td>
                  <td><span className="tag">{finding.category}</span></td>
                  <td>{finding.resourceName ?? "—"}</td>
                  <td className="kv">{finding.resourceGroup ?? "—"}</td>
                  <td style={{ maxWidth: 300, fontSize: 12, color: "var(--muted-light)" }}>
                    {finding.recommendation ?? finding.description ?? "—"}
                  </td>
                </tr>
              ))}
              {data.securityFindings.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-state">No findings match the current filter</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
