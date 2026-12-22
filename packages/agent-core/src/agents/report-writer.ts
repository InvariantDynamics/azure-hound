export interface ReportEvidenceItem {
  readonly id: string;
  readonly title: string;
  readonly summary?: string;
}

export function writeInvestigationReport(caseId: string, evidence: readonly ReportEvidenceItem[]): string {
  const lines = [`# Investigation Report: ${caseId}`, "", "## Evidence"];
  for (const item of evidence) {
    lines.push(`- [${item.id}] ${item.title}${item.summary ? `: ${item.summary}` : ""}`);
  }
  return lines.join("\n");
}
