import type { EvidenceSource, InvestigationCaseType, InvestigationScope, InvestigationSeedKind } from "@threat-hound/contracts";

export interface IntakeSeedInput {
  readonly kind: InvestigationSeedKind;
  readonly value: string;
}

export interface ExtractedIocs {
  readonly emails: readonly string[];
  readonly domains: readonly string[];
  readonly ips: readonly string[];
  readonly urls: readonly string[];
  readonly hashes: readonly string[];
}

export interface IntakeEvidenceWriterInput {
  readonly source: EvidenceSource;
  readonly title: string;
  readonly content: Readonly<Record<string, unknown>>;
}

export interface IntakeAgentInput {
  readonly seeds: readonly IntakeSeedInput[];
  readonly scope: InvestigationScope;
  readonly writeEvidence?: (input: IntakeEvidenceWriterInput) => Promise<string>;
}

export interface IntakeAgentResult {
  readonly investigationType: InvestigationCaseType;
  readonly iocs: ExtractedIocs;
  readonly validationErrors: readonly string[];
  readonly evidenceIds: readonly string[];
}

function unique(values: readonly string[]): readonly string[] {
  return Array.from(new Set(values));
}

export function extractIocs(text: string): ExtractedIocs {
  const urls = unique(Array.from(text.matchAll(/https?:\/\/[^\s"'<>]+/gi)).map((match) => match[0]));
  const emails = unique(Array.from(text.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)).map((match) => match[0].toLowerCase()));
  const ips = unique(Array.from(text.matchAll(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g)).map((match) => match[0]));
  const hashes = unique(Array.from(text.matchAll(/\b[a-f0-9]{32,64}\b/gi)).map((match) => match[0].toLowerCase()));
  const urlDomains = urls.map((url) => {
    try {
      return new URL(url).hostname.toLowerCase();
    } catch {
      return "";
    }
  });
  const plainDomains = Array.from(text.matchAll(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi)).map((match) => match[0].toLowerCase());

  return {
    emails,
    domains: unique([...urlDomains, ...plainDomains].filter((domain) => domain.length > 0 && !emails.some((email) => email.endsWith(`@${domain}`)))),
    ips,
    urls,
    hashes,
  };
}

export function determineInvestigationType(seeds: readonly IntakeSeedInput[], iocs: ExtractedIocs): InvestigationCaseType {
  if (seeds.some((seed) => seed.kind === "email") || iocs.emails.length > 0) {
    return "suspicious-email";
  }
  if (seeds.some((seed) => seed.kind === "url") || iocs.urls.length > 0) {
    return "suspicious-url";
  }
  if (seeds.some((seed) => seed.kind === "alert")) {
    return "endpoint-alert";
  }
  return "unknown";
}

export async function runIntakeAgent(input: IntakeAgentInput): Promise<IntakeAgentResult> {
  const text = input.seeds.map((seed) => seed.value).join("\n");
  const iocs = extractIocs(text);
  const validationErrors = input.scope.providers.length === 0 ? ["Investigation scope requires at least one provider."] : [];
  const investigationType = determineInvestigationType(input.seeds, iocs);
  const evidenceIds = input.writeEvidence
    ? [
        await input.writeEvidence({
          source: "internal-docs",
          title: "Intake IOC extraction",
          content: { seeds: input.seeds, iocs, investigationType, validationErrors },
        }),
      ]
    : [];

  return { investigationType, iocs, validationErrors, evidenceIds };
}
