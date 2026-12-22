export type SwarmProfileId = "quick-mail-triage" | "standard-mail-ir" | "deep-investigation";

export type AgentType =
  | "intake"
  | "defender-hunter"
  | "proofpoint"
  | "cloudflare"
  | "osint"
  | "report-writer"
  | "qa-skeptic";

export interface SwarmBudgets {
  readonly maxToolInvocations: number;
  readonly maxRuntimeSeconds: number;
  readonly maxEvidenceItems: number;
}

export interface AgentTask {
  readonly id: string;
  readonly agentType: AgentType;
  readonly dependsOn: readonly string[];
  readonly required: boolean;
}

export interface SwarmProfile {
  readonly id: SwarmProfileId;
  readonly displayName: string;
  readonly budgets: SwarmBudgets;
  readonly agents: readonly AgentType[];
  readonly taskGraph: readonly AgentTask[];
}

export interface SwarmRun {
  readonly id: string;
  readonly caseId: string;
  readonly profileId: SwarmProfileId;
  readonly status: "queued" | "running" | "succeeded" | "failed" | "blocked";
  readonly taskIds: readonly string[];
  readonly startedAt?: string;
  readonly completedAt?: string;
}

const QUICK_MAIL_TRIAGE_TASKS: readonly AgentTask[] = [
  { id: "intake", agentType: "intake", dependsOn: [], required: true },
  { id: "defender-hunter", agentType: "defender-hunter", dependsOn: ["intake"], required: true },
  { id: "osint", agentType: "osint", dependsOn: ["intake"], required: true },
  { id: "report-writer", agentType: "report-writer", dependsOn: ["defender-hunter", "osint"], required: true },
  { id: "qa-skeptic", agentType: "qa-skeptic", dependsOn: ["report-writer"], required: true },
];

const STANDARD_MAIL_IR_TASKS: readonly AgentTask[] = [
  { id: "intake", agentType: "intake", dependsOn: [], required: true },
  { id: "defender-hunter", agentType: "defender-hunter", dependsOn: ["intake"], required: true },
  { id: "proofpoint", agentType: "proofpoint", dependsOn: ["intake"], required: true },
  { id: "cloudflare", agentType: "cloudflare", dependsOn: ["intake"], required: true },
  { id: "osint", agentType: "osint", dependsOn: ["intake"], required: true },
  {
    id: "report-writer",
    agentType: "report-writer",
    dependsOn: ["defender-hunter", "proofpoint", "cloudflare", "osint"],
    required: true,
  },
  { id: "qa-skeptic", agentType: "qa-skeptic", dependsOn: ["report-writer"], required: true },
];

export const DEFAULT_SWARM_PROFILES: readonly SwarmProfile[] = [
  {
    id: "quick-mail-triage",
    displayName: "Quick Mail Triage",
    budgets: { maxToolInvocations: 10, maxRuntimeSeconds: 900, maxEvidenceItems: 25 },
    agents: ["intake", "defender-hunter", "osint", "report-writer", "qa-skeptic"],
    taskGraph: QUICK_MAIL_TRIAGE_TASKS,
  },
  {
    id: "standard-mail-ir",
    displayName: "Standard Mail IR",
    budgets: { maxToolInvocations: 25, maxRuntimeSeconds: 3600, maxEvidenceItems: 100 },
    agents: ["intake", "defender-hunter", "proofpoint", "cloudflare", "osint", "report-writer", "qa-skeptic"],
    taskGraph: STANDARD_MAIL_IR_TASKS,
  },
  {
    id: "deep-investigation",
    displayName: "Deep Investigation",
    budgets: { maxToolInvocations: 100, maxRuntimeSeconds: 14_400, maxEvidenceItems: 500 },
    agents: ["intake", "defender-hunter", "osint", "report-writer", "qa-skeptic"],
    taskGraph: QUICK_MAIL_TRIAGE_TASKS,
  },
];
