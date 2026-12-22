import type { Pool, PoolClient } from "pg";

export type RiskAssessmentSnapshotRecord = {
  id: string;
  tenantId: string;
  subscriptionId?: string | null;
  scopeLabel: string;
  assessment: Record<string, unknown>;
  narrative?: Record<string, unknown> | null;
  narrativeStatus: string;
  narrativeError?: string | null;
  llmProvider?: string | null;
  llmModel?: string | null;
  createdBy?: string | null;
  createdAt: string;
};

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

function rowToSnapshot(row: any): RiskAssessmentSnapshotRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    subscriptionId: row.subscription_id,
    scopeLabel: row.scope_label,
    assessment: row.assessment ?? {},
    narrative: row.narrative ?? null,
    narrativeStatus: row.narrative_status,
    narrativeError: row.narrative_error,
    llmProvider: row.llm_provider,
    llmModel: row.llm_model,
    createdBy: row.created_by,
    createdAt: row.created_at?.toISOString?.() ?? new Date(row.created_at).toISOString(),
  };
}

export async function createRiskAssessmentSnapshot(
  executor: Pool | PoolClient,
  params: {
    tenantId: string;
    subscriptionId?: string;
    scopeLabel: string;
    assessment: Record<string, unknown>;
    narrative?: Record<string, unknown> | null;
    narrativeStatus: string;
    narrativeError?: string | null;
    llmProvider?: string | null;
    llmModel?: string | null;
    createdBy?: string | null;
  },
): Promise<RiskAssessmentSnapshotRecord> {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      INSERT INTO risk_assessment_snapshots (
        tenant_id,
        subscription_id,
        scope_label,
        assessment,
        narrative,
        narrative_status,
        narrative_error,
        llm_provider,
        llm_model,
        created_by
      ) VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8, $9, $10)
      RETURNING
        id,
        tenant_id,
        subscription_id,
        scope_label,
        assessment,
        narrative,
        narrative_status,
        narrative_error,
        llm_provider,
        llm_model,
        created_by,
        created_at
    `,
    [
      params.tenantId,
      params.subscriptionId?.toLowerCase() ?? null,
      params.scopeLabel,
      JSON.stringify(params.assessment),
      params.narrative == null ? null : JSON.stringify(params.narrative),
      params.narrativeStatus,
      params.narrativeError ?? null,
      params.llmProvider ?? null,
      params.llmModel ?? null,
      params.createdBy ?? null,
    ],
  );

  return rowToSnapshot(result.rows[0]);
}

export async function getLatestRiskAssessmentSnapshot(
  executor: Pool | PoolClient,
  params: {
    tenantId: string;
    subscriptionId?: string;
  },
): Promise<RiskAssessmentSnapshotRecord | null> {
  const db = getExecutor(executor);
  const queryParams: unknown[] = [params.tenantId];
  const where = ["tenant_id = $1"];

  if (params.subscriptionId) {
    queryParams.push(params.subscriptionId.toLowerCase());
    where.push(`subscription_id = $${queryParams.length}`);
  } else {
    where.push("subscription_id IS NULL");
  }

  const result = await db.query(
    `
      SELECT
        id,
        tenant_id,
        subscription_id,
        scope_label,
        assessment,
        narrative,
        narrative_status,
        narrative_error,
        llm_provider,
        llm_model,
        created_by,
        created_at
      FROM risk_assessment_snapshots
      WHERE ${where.join(" AND ")}
      ORDER BY created_at DESC
      LIMIT 1
    `,
    queryParams,
  );

  return result.rows[0] ? rowToSnapshot(result.rows[0]) : null;
}
