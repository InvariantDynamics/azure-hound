export interface QaClaim {
  readonly text: string;
  readonly supportingEvidenceIds: readonly string[];
}

export interface QaFinding {
  readonly claim: string;
  readonly issue: string;
}

export function reviewClaimsForEvidence(claims: readonly QaClaim[]): readonly QaFinding[] {
  return claims
    .filter((claim) => claim.supportingEvidenceIds.length === 0)
    .map((claim) => ({ claim: claim.text, issue: "Unsupported conclusion: no supporting evidence IDs." }));
}
