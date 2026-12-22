import { ExportButton } from "../../components/export-button";
import { GenerateAssessmentButton } from "../../components/generate-assessment-button";
import { graphQL, isBackendUnavailable } from "../../lib/api";
import { getDemoRiskAssessment } from "../../lib/demo-mode";
import type {
  RiskAssessmentData,
  RiskAssessmentPageQuery,
  RiskAssessmentSnapshotData,
} from "../../lib/risk-assessment";
import { RISK_ASSESSMENT_PAGE_QUERY } from "../../lib/risk-assessment";
import { buildPathWithQuery } from "../../lib/url";

type SearchParams = {
  subscriptionId?: string;
};

function postureClass(posture: string): string {
  switch (posture.toLowerCase()) {
    case "critical":
      return "severity-critical";
    case "high":
      return "severity-high";
    case "elevated":
      return "severity-medium";
    case "moderate":
      return "severity-informational";
    default:
      return "severity-low";
  }
}

function recommendationClass(priority: string): string {
  switch (priority.toLowerCase()) {
    case "immediate":
      return "severity-critical";
    case "urgent":
      return "severity-high";
    case "nearterm":
      return "severity-medium";
    default:
      return "severity-informational";
  }
}

function findingPanelClass(severity: string): string {
  switch (severity.toLowerCase()) {
    case "critical":
      return "risk-critical";
    case "high":
      return "risk-high";
    default:
      return "risk-medium";
  }
}

export default async function RiskPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;

  let assessment: RiskAssessmentData;
  let latestSnapshot: RiskAssessmentSnapshotData | null = null;
  let isDemo = false;
  try {
    const data = await graphQL<RiskAssessmentPageQuery>(RISK_ASSESSMENT_PAGE_QUERY, {
      subscriptionId: params.subscriptionId,
    });
    assessment = data.riskAssessment;
    latestSnapshot = data.latestRiskAssessmentSnapshot ?? null;
  } catch (error) {
    if (!isBackendUnavailable(error)) throw error;
    assessment = getDemoRiskAssessment(params.subscriptionId);
    isDemo = true;
  }

  const exportMdHref = buildPathWithQuery("/api/reports/risk", {
    subscriptionId: params.subscriptionId,
    format: "md",
  });
  const exportCsvHref = buildPathWithQuery("/api/reports/risk", {
    subscriptionId: params.subscriptionId,
    format: "csv",
  });
  const metrics = assessment.metrics;

  return (
    <div className="grid" style={{ gap: 18 }}>
      {isDemo && (
        <div className="alert alert-warning">
          <strong>Demo Mode</strong> — API backend not connected. Showing a representative assessment payload so the UI and export flow remain usable offline.
        </div>
      )}

      <div className="page-header-row">
        <div>
          <h1 className="page-title">Risk Assessment</h1>
          <p className="page-subtitle">
            {assessment.scopeLabel} · Generated {assessment.generatedAt.slice(0, 10)}
          </p>
        </div>
        <div className="btn-group">
          {!isDemo && <GenerateAssessmentButton subscriptionId={params.subscriptionId} />}
          <ExportButton href={exportMdHref} label="Export MD" />
          <ExportButton href={exportCsvHref} label="Export CSV" />
        </div>
      </div>

      <div className={`alert ${assessment.posture === "Critical" ? "alert-critical" : "alert-warning"}`}>
        <strong>{assessment.headline}</strong> This assessment is deterministic and derived from inventory, security, remediation, and run-health telemetry.
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ marginBottom: 6 }}>Latest Saved Snapshot</h2>
            {latestSnapshot ? (
              <p className="kv">
                Saved {latestSnapshot.createdAt.slice(0, 19).replace("T", " ")} · Narrative status {latestSnapshot.narrativeStatus}
                {latestSnapshot.llmModel ? ` · ${latestSnapshot.llmModel}` : ""}
              </p>
            ) : (
              <p style={{ marginBottom: 0 }}>
                No persisted snapshot exists for this scope yet. Generate one to capture a reproducible evidence bundle and, when configured, an LLM-authored narrative.
              </p>
            )}
          </div>
          {latestSnapshot && (
            <span className={`severity ${recommendationClass(latestSnapshot.narrativeStatus === "generated" ? "NearTerm" : "Strategic")}`}>
              {latestSnapshot.narrativeStatus}
            </span>
          )}
        </div>
        {latestSnapshot?.narrative ? (
          <div style={{ display: "grid", gap: 12, marginTop: 18 }}>
            <div>
              <strong style={{ color: "var(--ink-strong)" }}>Executive Narrative</strong>
              <p style={{ margin: "6px 0 0" }}>{latestSnapshot.narrative.executiveSummary}</p>
            </div>
            <div>
              <strong style={{ color: "var(--ink-strong)" }}>Analyst Notes</strong>
              <p style={{ margin: "6px 0 0" }}>{latestSnapshot.narrative.analystNotes}</p>
            </div>
            {latestSnapshot.narrative.priorityFocus.length > 0 && (
              <div>
                <strong style={{ color: "var(--ink-strong)" }}>Priority Focus</strong>
                <div className="kv" style={{ display: "grid", gap: 4, marginTop: 6 }}>
                  {latestSnapshot.narrative.priorityFocus.map((item) => (
                    <div key={item}>• {item}</div>
                  ))}
                </div>
              </div>
            )}
            <p className="kv" style={{ marginBottom: 0 }}>
              {latestSnapshot.narrative.disclaimer}
            </p>
          </div>
        ) : latestSnapshot ? (
          <div style={{ marginTop: 18 }}>
            <p style={{ marginBottom: 0 }}>
              {latestSnapshot.narrativeStatus === "failed"
                ? `Narrative generation failed: ${latestSnapshot.narrativeError ?? "Unknown error"}`
                : "This snapshot was saved without an LLM narrative. Set ASSESSMENT_LLM_PROVIDER, ASSESSMENT_LLM_API_KEY, and ASSESSMENT_LLM_MODEL to enable generated reporting."}
            </p>
          </div>
        ) : null}
      </div>

      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h2 style={{ marginBottom: 6 }}>Executive Summary</h2>
            <p style={{ marginBottom: 10 }}>{assessment.summary}</p>
            <span className={`severity ${postureClass(assessment.posture)}`}>{assessment.posture}</span>
          </div>
          <div className={`card ${assessment.posture === "Critical" ? "card-critical" : "card-high"}`} style={{ minWidth: 220, padding: "14px 18px" }}>
            <h3>Overall Risk Score</h3>
            <p className={`metric ${assessment.posture === "Critical" ? "metric-critical" : ""}`}>{assessment.overallRiskScore.toFixed(1)}</p>
            <p className="kv">
              {metrics.totalResources} resources · {metrics.totalFindings} findings
            </p>
          </div>
        </div>
      </div>

      <div className="grid four">
        <div className={`card ${metrics.criticalFindings > 0 ? "card-critical" : ""}`}>
          <h3>Critical Findings</h3>
          <p className={`metric ${metrics.criticalFindings > 0 ? "metric-critical" : ""}`}>{metrics.criticalFindings}</p>
        </div>
        <div className={`card ${metrics.internetExposedResources + metrics.publicAccessResources > 0 ? "card-high" : ""}`}>
          <h3>Exposed Resources</h3>
          <p className="metric" style={{ color: "var(--high)" }}>
            {metrics.internetExposedResources + metrics.publicAccessResources}
          </p>
          <p className="kv">{metrics.internetExposedResources} internet-exposed · {metrics.publicAccessResources} public-access</p>
        </div>
        <div className="card">
          <h3>Diagnostic Coverage</h3>
          <p className="metric">{metrics.diagnosticCoveragePercent.toFixed(1)}%</p>
          <p className="kv">SRE score {metrics.overallSreScore.toFixed(1)}</p>
        </div>
        <div className="card">
          <h3>Remediation Coverage</h3>
          <p className="metric">{metrics.remediationCoveragePercent.toFixed(1)}%</p>
          <p className="kv">{metrics.remediationResearchRequiredCount} item(s) still need research</p>
        </div>
      </div>

      <div className="card">
        <h2>Material Findings</h2>
        <p style={{ marginBottom: 16 }}>
          These findings are generated from current platform signals and are intended to be evidence-bearing inputs for future LLM-authored narrative reports.
        </p>
        {assessment.findings.map((finding) => (
          <div key={finding.id} className={`risk-finding-card ${findingPanelClass(finding.severity)}`}>
            <div className="risk-label-col">
              <span className={`severity severity-${finding.severity.toLowerCase() === "low" ? "informational" : finding.severity.toLowerCase()}`}>
                {finding.severity}
              </span>
              <span className="kv" style={{ fontSize: 11, lineHeight: 1.4 }}>{finding.category}</span>
            </div>
            <div className="risk-body-col">
              <h4>{finding.title}</h4>
              <p style={{ marginBottom: 8 }}>{finding.summary}</p>
              <p style={{ marginBottom: 10 }}>{finding.impact}</p>
              <div className="kv" style={{ display: "grid", gap: 4 }}>
                {finding.evidence.map((item) => (
                  <div key={item}>• {item}</div>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2>Recommended Next Steps</h2>
        {assessment.recommendations.map((recommendation, index) => (
          <div
            key={recommendation.id}
            style={{
              display: "grid",
              gridTemplateColumns: "40px 120px 1fr",
              gap: 16,
              padding: "14px 0",
              borderBottom: index === assessment.recommendations.length - 1 ? "none" : "1px solid var(--border)",
              alignItems: "start",
            }}
          >
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                background: "var(--brand-soft)",
                border: "1px solid rgba(59,130,246,0.3)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--brand)",
                fontWeight: 700,
                fontSize: 15,
                flexShrink: 0,
              }}
            >
              {index + 1}
            </div>
            <div>
              <span className={`severity ${recommendationClass(recommendation.priority)}`}>
                {recommendation.priority}
              </span>
            </div>
            <div>
              <strong style={{ color: "var(--ink-strong)", fontSize: 14 }}>{recommendation.title}</strong>
              <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--muted-light)" }}>{recommendation.detail}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid two">
        <div className="card">
          <h3>Assessment Signals</h3>
          <div className="kv" style={{ lineHeight: 2 }}>
            <div>Resource Groups: {metrics.totalResourceGroups}</div>
            <div>Active Alerts: {metrics.activeAlerts}</div>
            <div>Unhealthy Assessments: {metrics.unhealthyAssessments}</div>
            <div>Tag Coverage: {metrics.tagCoveragePercent.toFixed(1)}%</div>
            <div>Secure Score: {metrics.secureScorePercent == null ? "n/a" : `${metrics.secureScorePercent.toFixed(1)}%`}</div>
          </div>
        </div>
        <div className="card">
          <h3>Provenance</h3>
          <div className="kv" style={{ lineHeight: 2 }}>
            <div>Source: Deterministic assessment heuristic</div>
            <div>Inputs: inventory, findings, remediation, SRE, discovery telemetry</div>
            <div>Generated: {assessment.generatedAt}</div>
            <div>Scope: {assessment.scopeLabel}</div>
            {latestSnapshot && <div>Latest Snapshot: {latestSnapshot.createdAt}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
