import { NextRequest, NextResponse } from "next/server";
import { graphQL, isBackendUnavailable } from "../../../../lib/api";
import { getDemoRiskAssessment } from "../../../../lib/demo-mode";
import { escapeMarkdownCell, escapeMarkdownText, toCsv as serializeCsv } from "../../../../lib/report-utils";
import type {
  RiskAssessmentData,
  RiskAssessmentPageQuery,
  RiskAssessmentSnapshotData,
} from "../../../../lib/risk-assessment";
import { RISK_ASSESSMENT_PAGE_QUERY } from "../../../../lib/risk-assessment";

function toMarkdown(assessment: RiskAssessmentData, snapshot?: RiskAssessmentSnapshotData | null): string {
  const lines: string[] = [];
  lines.push(`# Risk Assessment: ${escapeMarkdownText(assessment.scopeLabel)}`);
  lines.push("");
  lines.push(`*Generated: ${escapeMarkdownText(assessment.generatedAt)}*`);
  if (snapshot) {
    lines.push(`*Saved Snapshot: ${escapeMarkdownText(snapshot.createdAt)} · Narrative Status: ${escapeMarkdownText(snapshot.narrativeStatus)}*`);
  }
  lines.push("");
  lines.push("## Executive Summary");
  lines.push("");
  lines.push(`**${escapeMarkdownText(assessment.headline)}**`);
  lines.push("");
  lines.push(escapeMarkdownText(assessment.summary));
  lines.push("");
  if (snapshot?.narrative) {
    lines.push("## LLM Narrative");
    lines.push("");
    lines.push(escapeMarkdownText(snapshot.narrative.executiveSummary));
    lines.push("");
    lines.push("### Analyst Notes");
    lines.push("");
    lines.push(escapeMarkdownText(snapshot.narrative.analystNotes));
    lines.push("");
    if (snapshot.narrative.priorityFocus.length > 0) {
      lines.push("### Priority Focus");
      lines.push("");
      for (const item of snapshot.narrative.priorityFocus) {
        lines.push(`- ${escapeMarkdownText(item)}`);
      }
      lines.push("");
    }
    lines.push(`> ${escapeMarkdownText(snapshot.narrative.disclaimer)}`);
    lines.push("");
  }
  lines.push("## Overview");
  lines.push("");
  lines.push("| Metric | Value |");
  lines.push("|--------|-------|");
  lines.push(`| Overall Risk Score | ${assessment.overallRiskScore.toFixed(1)} |`);
  lines.push(`| Posture | ${escapeMarkdownCell(assessment.posture)} |`);
  lines.push(`| Total Resources | ${assessment.metrics.totalResources} |`);
  lines.push(`| Total Findings | ${assessment.metrics.totalFindings} |`);
  lines.push(`| Critical Findings | ${assessment.metrics.criticalFindings} |`);
  lines.push(`| High Findings | ${assessment.metrics.highFindings} |`);
  lines.push(`| Internet Exposed Resources | ${assessment.metrics.internetExposedResources} |`);
  lines.push(`| Public Access Resources | ${assessment.metrics.publicAccessResources} |`);
  lines.push(`| Diagnostic Coverage | ${assessment.metrics.diagnosticCoveragePercent.toFixed(1)}% |`);
  lines.push(`| Remediation Coverage | ${assessment.metrics.remediationCoveragePercent.toFixed(1)}% |`);
  if (assessment.metrics.secureScorePercent != null) {
    lines.push(`| Secure Score | ${assessment.metrics.secureScorePercent.toFixed(1)}% |`);
  }
  lines.push("");
  lines.push("## Material Findings");
  lines.push("");
  for (const finding of assessment.findings) {
    lines.push(`### ${escapeMarkdownText(finding.title)}`);
    lines.push(`- **Severity:** ${escapeMarkdownText(finding.severity)}`);
    lines.push(`- **Category:** ${escapeMarkdownText(finding.category)}`);
    lines.push(`- **Summary:** ${escapeMarkdownText(finding.summary)}`);
    lines.push(`- **Impact:** ${escapeMarkdownText(finding.impact)}`);
    lines.push("- **Evidence:**");
    for (const evidence of finding.evidence) {
      lines.push(`  - ${escapeMarkdownText(evidence)}`);
    }
    lines.push("");
  }
  lines.push("## Recommendations");
  lines.push("");
  for (const recommendation of assessment.recommendations) {
    lines.push(`- **[${escapeMarkdownText(recommendation.priority)}] ${escapeMarkdownText(recommendation.title)}:** ${escapeMarkdownText(recommendation.detail)}`);
  }
  lines.push("");
  return lines.join("\n");
}

function toCsv(assessment: RiskAssessmentData, snapshot?: RiskAssessmentSnapshotData | null): string {
  const rows: string[][] = [];
  rows.push(["Section", "Level", "Title", "Detail", "Evidence"]);
  rows.push(["Summary", assessment.posture, assessment.headline, assessment.summary, assessment.scopeLabel]);

  if (snapshot?.narrative) {
    rows.push(["Narrative", snapshot.narrativeStatus, "Executive Summary", snapshot.narrative.executiveSummary, snapshot.createdAt]);
    rows.push(["Narrative", snapshot.narrativeStatus, "Analyst Notes", snapshot.narrative.analystNotes, snapshot.narrative.disclaimer]);
    for (const item of snapshot.narrative.priorityFocus) {
      rows.push(["Narrative", snapshot.narrativeStatus, "Priority Focus", item, ""]);
    }
  }

  rows.push(["Metric", "Score", "Overall Risk Score", assessment.overallRiskScore.toFixed(1), ""]);
  rows.push(["Metric", "Count", "Total Resources", String(assessment.metrics.totalResources), ""]);
  rows.push(["Metric", "Count", "Total Findings", String(assessment.metrics.totalFindings), ""]);
  rows.push(["Metric", "Count", "Critical Findings", String(assessment.metrics.criticalFindings), ""]);
  rows.push(["Metric", "Count", "High Findings", String(assessment.metrics.highFindings), ""]);
  rows.push(["Metric", "Percent", "Diagnostic Coverage", assessment.metrics.diagnosticCoveragePercent.toFixed(1), ""]);
  rows.push(["Metric", "Percent", "Remediation Coverage", assessment.metrics.remediationCoveragePercent.toFixed(1), ""]);

  for (const finding of assessment.findings) {
    rows.push([
      "Finding",
      finding.severity,
      finding.title,
      `${finding.category}: ${finding.summary} ${finding.impact}`,
      finding.evidence.join(" | "),
    ]);
  }

  for (const recommendation of assessment.recommendations) {
    rows.push([
      "Recommendation",
      recommendation.priority,
      recommendation.title,
      recommendation.detail,
      "",
    ]);
  }

  return serializeCsv(rows);
}

export async function GET(request: NextRequest) {
  const format = request.nextUrl.searchParams.get("format") ?? "md";
  const subscriptionId = request.nextUrl.searchParams.get("subscriptionId") ?? undefined;

  let assessment: RiskAssessmentData;
  let snapshot: RiskAssessmentSnapshotData | null = null;
  try {
    const data = await graphQL<RiskAssessmentPageQuery>(RISK_ASSESSMENT_PAGE_QUERY, { subscriptionId });
    assessment = data.latestRiskAssessmentSnapshot?.assessment ?? data.riskAssessment;
    snapshot = data.latestRiskAssessmentSnapshot ?? null;
  } catch (error) {
    if (!isBackendUnavailable(error)) {
      const detail = error instanceof Error ? error.message : "Unknown error";
      return NextResponse.json({ error: "Export failed", detail }, { status: 500 });
    }

    assessment = getDemoRiskAssessment(subscriptionId);
  }

  const date = assessment.generatedAt.slice(0, 10);

  if (format === "csv") {
    return new NextResponse(toCsv(assessment, snapshot), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="risk-assessment-${date}.csv"`,
      },
    });
  }

  return new NextResponse(toMarkdown(assessment, snapshot), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="risk-assessment-${date}.md"`,
    },
  });
}
