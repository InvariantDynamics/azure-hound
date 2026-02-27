import type { Pool, PoolClient } from "pg";

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

export async function recordAuditEvent(
  executor: Pool | PoolClient,
  params: {
    actorId?: string;
    actorEmail?: string;
    action: string;
    entityType?: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `
      INSERT INTO audit_events (actor_id, actor_email, action, entity_type, entity_id, metadata)
      VALUES ($1,$2,$3,$4,$5,$6::jsonb)
    `,
    [
      params.actorId ?? null,
      params.actorEmail ?? null,
      params.action,
      params.entityType ?? null,
      params.entityId ?? null,
      JSON.stringify(params.metadata ?? {}),
    ],
  );
}

export async function createExportRequest(
  executor: Pool | PoolClient,
  params: {
    requestedBy: string;
    format: "csv" | "parquet";
    filters: Record<string, unknown>;
  },
) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      INSERT INTO export_requests (requested_by, format, filters, status)
      VALUES ($1, $2, $3::jsonb, 'queued')
      RETURNING id, requested_by, format, filters, status, created_at
    `,
    [params.requestedBy, params.format, JSON.stringify(params.filters)],
  );

  return result.rows[0];
}

export async function markExportRequestCompleted(
  executor: Pool | PoolClient,
  id: string,
  downloadUrl: string,
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `
      UPDATE export_requests
      SET status = 'completed', download_url = $2, completed_at = NOW()
      WHERE id = $1
    `,
    [id, downloadUrl],
  );
}
