import Link from "next/link";
import { graphQL, isBackendUnavailable } from "../../lib/api";
import { ExportButton } from "../../components/export-button";
import { ScoreBar } from "../../components/score-bar";
import { getDemoSreData } from "../../lib/demo-mode";
import { buildPathWithQuery } from "../../lib/url";

type SearchParams = { subscriptionId?: string };

type SrePageQuery = {
  sreOverview: {
    overallScore: number;
    grade: string;
    summary: string;
    inventoryFreshnessScore: number;
    observabilityFoundationScore: number;
    alertingScore: number;
    runHealthScore: number;
    totalPrimaryResources: number;
    monitoredResources: number;
    diagnosticCoveragePercent: number;
    logAnalyticsWorkspaces: number;
    applicationInsightsComponents: number;
    actionGroups: number;
    metricAlerts: number;
    queryAlerts: number;
    dataCollectionRules: number;
    latestDiscoveryAt?: string | null;
    discoveryRuns7d: number;
    failedDiscoveryRuns7d: number;
    recommendations: Array<{ priority: string; title: string; detail: string }>;
  };
};

const QUERY = `
query SrePage($subscriptionId: String) {
  sreOverview(subscriptionId: $subscriptionId) {
    overallScore grade summary
    inventoryFreshnessScore observabilityFoundationScore alertingScore runHealthScore
    totalPrimaryResources monitoredResources diagnosticCoveragePercent
    logAnalyticsWorkspaces applicationInsightsComponents
    actionGroups metricAlerts queryAlerts dataCollectionRules
    latestDiscoveryAt discoveryRuns7d failedDiscoveryRuns7d
    recommendations { priority title detail }
  }
}
`;

function gradeColor(grade: string) {
  if (grade === "A") return "var(--low)";
  if (grade === "B") return "var(--brand)";
  if (grade === "C") return "var(--medium)";
  return "var(--critical)";
}

export default async function SrePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  let data: SrePageQuery;
  let isDemo = false;
  try {
    data = await graphQL<SrePageQuery>(QUERY, { subscriptionId: params.subscriptionId });
  } catch (error) {
    if (!isBackendUnavailable(error)) throw error;
    data = getDemoSreData();
    isDemo = true;
  }
  const ov = data.sreOverview;
  const exportMdHref = buildPathWithQuery("/api/reports/sre", {
    subscriptionId: params.subscriptionId,
    format: "md",
  });
  const exportCsvHref = buildPathWithQuery("/api/reports/sre", {
    subscriptionId: params.subscriptionId,
    format: "csv",
  });

  const scoreDimensions = [
    { label: "Inventory Freshness",       value: ov.inventoryFreshnessScore },
    { label: "Observability Foundation",  value: ov.observabilityFoundationScore },
    { label: "Alerting",                  value: ov.alertingScore },
    { label: "Run Health",                value: ov.runHealthScore },
  ];

  return (
    <div className="grid" style={{ gap: 18 }}>
      {isDemo && (
        <div className="alert alert-warning">
          <strong>Demo Mode</strong> — API backend not connected. Showing representative sample data so you can preview the UI. Connect the backend to see your live SRE posture.
        </div>
      )}
      <div className="page-header-row">
        <div>
          <h1 className="page-title">SRE Posture</h1>
          <p className="page-subtitle">
            Heuristic operational readiness based on Azure Monitor inventory and discovery-run health.
            Not a substitute for SLIs, SLOs, or real production telemetry.
          </p>
        </div>
        <div className="btn-group">
          <Link href="/runs" className="btn btn-ghost">Inventory Runs →</Link>
          <ExportButton href={exportMdHref} label="Export MD" />
          <ExportButton href={exportCsvHref} label="Export CSV" />
        </div>
      </div>

      <div className="grid four">
        <div className="card" style={{ gridColumn: "span 1" }}>
          <h3>Overall Grade</h3>
          <p className="metric metric-lg" style={{ color: gradeColor(ov.grade) }}>{ov.grade}</p>
          <p className="kv">{ov.overallScore.toFixed(1)} / 100</p>
          <ScoreBar value={ov.overallScore} color="brand" />
        </div>
        <div className="card">
          <h3>Diagnostic Coverage</h3>
          <p className="metric">{ov.diagnosticCoveragePercent.toFixed(1)}%</p>
          <p className="kv">{ov.monitoredResources} of {ov.totalPrimaryResources} primary resources</p>
          <ScoreBar value={ov.diagnosticCoveragePercent} />
        </div>
        <div className="card">
          <h3>Alert Rules</h3>
          <p className="metric">{ov.metricAlerts + ov.queryAlerts}</p>
          <p className="kv">{ov.metricAlerts} metric · {ov.queryAlerts} query</p>
        </div>
        <div className="card">
          <h3>Latest Discovery</h3>
          <p className="metric">{ov.latestDiscoveryAt ? ov.latestDiscoveryAt.slice(0, 10) : "n/a"}</p>
          <p className="kv">{ov.latestDiscoveryAt ? ov.latestDiscoveryAt.slice(11, 19) : "no success recorded"}</p>
        </div>
      </div>

      <div className="card">
        <h3>Score Breakdown</h3>
        <div className="grid two" style={{ marginTop: 8 }}>
          {scoreDimensions.map((dim) => (
            <div key={dim.label}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                <span style={{ fontSize: 13, color: "var(--muted-light)" }}>{dim.label}</span>
                <span className="kv">{dim.value.toFixed(1)}</span>
              </div>
              <ScoreBar value={dim.value} />
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Assessment</h3>
        <p style={{ margin: 0, color: "var(--ink)", lineHeight: 1.7 }}>{ov.summary}</p>
      </div>

      <div className="grid two">
        <div className="card">
          <h3>Monitor Asset Inventory</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Capability</th><th style={{ textAlign: "right" }}>Count</th></tr>
              </thead>
              <tbody>
                {[
                  ["Log Analytics Workspaces", ov.logAnalyticsWorkspaces],
                  ["Application Insights", ov.applicationInsightsComponents],
                  ["Action Groups", ov.actionGroups],
                  ["Metric Alerts", ov.metricAlerts],
                  ["Query Alerts", ov.queryAlerts],
                  ["Data Collection Rules", ov.dataCollectionRules],
                  ["Discovery Runs (7d)", ov.discoveryRuns7d],
                  ["Failed Discovery Runs (7d)", ov.failedDiscoveryRuns7d],
                ].map(([label, count]) => (
                  <tr key={String(label)}>
                    <td>{label}</td>
                    <td style={{ textAlign: "right" }}>
                      <span className="kv">{count}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h3>Recommended Next Steps</h3>
          {ov.recommendations.length === 0 ? (
            <div className="empty-state">No posture gaps flagged by current heuristic.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
              {ov.recommendations.map((rec) => (
                <div
                  key={`${rec.priority}-${rec.title}`}
                  style={{
                    padding: "10px 12px",
                    background: "var(--bg-elevated)",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid var(--border)",
                  }}
                >
                  <div style={{ display: "flex", gap: 8, marginBottom: 4 }}>
                    <span className={`severity severity-${rec.priority.toLowerCase()}`}>{rec.priority}</span>
                    <strong style={{ fontSize: 13, color: "var(--ink-strong)" }}>{rec.title}</strong>
                  </div>
                  <p style={{ margin: 0, fontSize: 12, color: "var(--muted-light)" }}>{rec.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
