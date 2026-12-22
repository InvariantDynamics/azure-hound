import { DEFAULT_SWARM_PROFILES, type AgentTask, type SwarmBudgets, type SwarmProfileId } from "@threat-hound/contracts";

export interface PlannedAgentTask extends AgentTask {
  readonly status: "queued" | "blocked";
  readonly blockReason?: string;
}

export interface CasePlan {
  readonly caseId: string;
  readonly profileId: SwarmProfileId;
  readonly budgets: SwarmBudgets;
  readonly tasks: readonly PlannedAgentTask[];
  readonly blocked: boolean;
}

export interface PlanCaseOptions {
  readonly caseId: string;
  readonly profileId?: SwarmProfileId;
  readonly remainingToolInvocations?: number;
}

export function buildQuickMailTriageTaskGraph(): readonly AgentTask[] {
  return DEFAULT_SWARM_PROFILES.find((profile) => profile.id === "quick-mail-triage")?.taskGraph ?? [];
}

export function planCase(options: PlanCaseOptions): CasePlan {
  const profile = DEFAULT_SWARM_PROFILES.find((candidate) => candidate.id === (options.profileId ?? "quick-mail-triage"));
  if (!profile) {
    throw new Error(`Unknown swarm profile: ${options.profileId}`);
  }

  const budgetBlocked = (options.remainingToolInvocations ?? profile.budgets.maxToolInvocations) < profile.taskGraph.length;
  return {
    caseId: options.caseId,
    profileId: profile.id,
    budgets: profile.budgets,
    blocked: budgetBlocked,
    tasks: profile.taskGraph.map((task) => ({
      ...task,
      status: budgetBlocked ? "blocked" : "queued",
      blockReason: budgetBlocked ? "Insufficient tool invocation budget for planned task graph." : undefined,
    })),
  };
}
