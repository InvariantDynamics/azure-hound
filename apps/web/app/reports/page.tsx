import { ExportButton } from "../../components/export-button";

const reports = [
  {
    id: "risk",
    title: "Risk Assessment",
    description: "Deterministic tenant risk assessment built from inventory, security findings, remediation readiness, and SRE posture signals.",
    formats: [
      { label: "Export MD",  href: "/api/reports/risk?format=md" },
      { label: "Export CSV", href: "/api/reports/risk?format=csv" },
    ],
    badge: "Live / Demo",
    badgeClass: "severity-informational",
  },
  {
    id: "security",
    title: "Security Findings",
    description: "Bulk export of Defender for Cloud findings — severity, category, affected resources, and remediation recommendations.",
    formats: [
      { label: "Export CSV", href: "/api/reports/security?format=csv" },
      { label: "Export MD",  href: "/api/reports/security?format=md" },
    ],
    badge: "Live / Demo",
    badgeClass: "severity-informational",
  },
  {
    id: "remediation",
    title: "Remediation Queue",
    description: "Prioritized remediation items with CLI playbooks, rationale, and validation steps for each security finding.",
    formats: [
      { label: "Export CSV", href: "/api/reports/remediation?format=csv" },
      { label: "Export MD",  href: "/api/reports/remediation?format=md" },
    ],
    badge: "Live / Demo",
    badgeClass: "severity-informational",
  },
  {
    id: "inventory",
    title: "Resource Inventory",
    description: "Bulk Azure resource inventory export — names, types, locations, subscriptions, resource groups, and tag coverage.",
    formats: [
      { label: "Export CSV", href: "/api/reports/inventory?format=csv" },
      { label: "Export MD",  href: "/api/reports/inventory?format=md" },
    ],
    badge: "Live / Demo",
    badgeClass: "severity-informational",
  },
  {
    id: "sre",
    title: "SRE Posture Report",
    description: "Heuristic SRE posture summary — scores, coverage percentages, monitor asset inventory, and prioritized next steps.",
    formats: [
      { label: "Export MD",  href: "/api/reports/sre?format=md" },
      { label: "Export CSV", href: "/api/reports/sre?format=csv" },
    ],
    badge: "Live / Demo",
    badgeClass: "severity-informational",
  },
];

export default function ReportsPage() {
  return (
    <div className="grid" style={{ gap: 18 }}>
      <div>
        <h1 className="page-title">Reports</h1>
        <p className="page-subtitle">
          Export inventory, security, SRE, remediation, and risk data as CSV or Markdown files.
          Page-level exports preserve active filters when launched from the corresponding view.
        </p>
      </div>

      <div className="alert alert-info">
        Reports marked <strong>Live / Demo</strong> use the API backend when it is available and fall back to representative sample data for offline UI review.
      </div>

      {reports.map((report) => (
        <div key={report.id} className="card" style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 16, alignItems: "center" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
              <h2 style={{ margin: 0 }}>{report.title}</h2>
              <span className={`severity ${report.badgeClass}`}>{report.badge}</span>
            </div>
            <p style={{ margin: 0 }}>{report.description}</p>
          </div>
          <div className="btn-group" style={{ justifyContent: "flex-end" }}>
            {report.formats.map((f) => (
              <ExportButton key={f.label} href={f.href} label={f.label} small />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
