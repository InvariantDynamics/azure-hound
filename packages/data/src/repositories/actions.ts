import type { Pool, PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";
import type { ActionExecutionStatus, ActionRisk, ActionType } from "@threat-hound/contracts";

type Executor = Pool | PoolClient;

export interface CreateActionProposalInput {
  readonly id?: string;
  readonly caseId: string;
  readonly proposedByAgent: string;
  readonly actionType: ActionType;
  readonly risk: ActionRisk;
  readonly requiresApproval?: boolean;
  readonly requiredRole?: string | null;
  readonly requiredPimRole?: string | null;
  readonly rationale: string;
  readonly supportingEvidenceIds?: readonly string[];
}

export interface ActionProposalFilters {
  readonly caseId?: string;
  readonly executionStatus?: ActionExecutionStatus;
  readonly limit?: number;
}

export async function createActionProposal(executor: Executor, input: CreateActionProposalInput): Promise<string> {
  const id = input.id ?? uuidv4();
  await executor.query(
    `
      INSERT INTO action_proposals (
        id,
        case_id,
        proposed_by_agent,
        action_type,
        risk,
        requires_approval,
        required_role,
        required_pim_role,
        rationale,
        supporting_evidence_ids
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
    `,
    [
      id,
      input.caseId,
      input.proposedByAgent,
      input.actionType,
      input.risk,
      input.requiresApproval ?? true,
      input.requiredRole ?? null,
      input.requiredPimRole ?? null,
      input.rationale,
      JSON.stringify(input.supportingEvidenceIds ?? []),
    ],
  );
  return id;
}

export async function listActionProposals(executor: Executor, filters: ActionProposalFilters = {}) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filters.caseId) {
    params.push(filters.caseId);
    where.push(`case_id = $${params.length}`);
  }
  if (filters.executionStatus) {
    params.push(filters.executionStatus);
    where.push(`execution_status = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const result = await executor.query(
    `
      SELECT id, case_id, proposed_by_agent, action_type, risk, requires_approval, required_role, required_pim_role, rationale, supporting_evidence_ids, execution_status, created_at, decided_at, decided_by
      FROM action_proposals
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `,
    params,
  );
  return result.rows;
}

export async function setActionProposalStatus(
  executor: Executor,
  id: string,
  caseId: string,
  status: Extract<ActionExecutionStatus, "approved" | "rejected" | "cancelled">,
  decidedBy: string,
  approverRoles: readonly string[] = [],
  activePimRoles: readonly string[] = [],
): Promise<boolean> {
  const result = await executor.query(
    `
      UPDATE action_proposals
      SET execution_status = $3,
          decided_by = $4,
          decided_at = NOW()
      WHERE id = $1
        AND case_id = $2
        AND execution_status = 'proposed'
        AND requires_approval = TRUE
        AND (required_role IS NULL OR required_role = ANY($5::text[]))
        AND (required_pim_role IS NULL OR required_pim_role = ANY($6::text[]))
    `,
    [id, caseId, status, decidedBy, approverRoles, activePimRoles],
  );
  return (result.rowCount ?? 0) > 0;
}
