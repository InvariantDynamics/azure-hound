import type { Pool, PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";
import type { JobStatus } from "@threat-hound/contracts";

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

export type JobType = "discovery" | "cost" | "security";

export async function createJob(
  executor: Pool | PoolClient,
  params: {
    id?: string;
    type: JobType;
    status?: JobStatus;
    tenantId?: string;
    subscriptionId?: string;
    correlationId: string;
    scheduledAt: string;
  },
): Promise<string> {
  const db = getExecutor(executor);
  const id = params.id ?? uuidv4();

  await db.query(
    `
      INSERT INTO jobs (
        id,
        type,
        status,
        tenant_id,
        subscription_id,
        correlation_id,
        scheduled_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7)
    `,
    [
      id,
      params.type,
      params.status ?? "queued",
      params.tenantId ?? null,
      params.subscriptionId ?? null,
      params.correlationId,
      params.scheduledAt,
    ],
  );

  return id;
}

export async function updateJobStatus(
  executor: Pool | PoolClient,
  jobId: string,
  status: JobStatus,
  errorMessage?: string,
): Promise<void> {
  const db = getExecutor(executor);
  const startedAt = status === "running" ? "NOW()" : "started_at";
  const completedAt = ["succeeded", "failed", "dead-lettered"].includes(status) ? "NOW()" : "completed_at";

  await db.query(
    `
      UPDATE jobs
      SET
        status = $2,
        error_message = $3,
        started_at = ${startedAt},
        completed_at = ${completedAt},
        updated_at = NOW()
      WHERE id = $1
    `,
    [jobId, status, errorMessage ?? null],
  );
}

export async function recordJobAttempt(
  executor: Pool | PoolClient,
  params: {
    jobId: string;
    attemptNumber: number;
    status: JobStatus;
    startedAt: string;
    finishedAt?: string;
    message?: string;
  },
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `
      INSERT INTO job_attempts (job_id, attempt_number, status, started_at, finished_at, message)
      VALUES ($1,$2,$3,$4,$5,$6)
    `,
    [
      params.jobId,
      params.attemptNumber,
      params.status,
      params.startedAt,
      params.finishedAt ?? null,
      params.message ?? null,
    ],
  );
}

export async function listJobs(
  executor: Pool | PoolClient,
  filters: {
    type?: JobType;
    status?: JobStatus;
    limit?: number;
  },
) {
  const db = getExecutor(executor);
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.type) {
    params.push(filters.type);
    where.push(`type = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 500));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const result = await db.query(
    `
      SELECT id, type, status, tenant_id, subscription_id, correlation_id, scheduled_at, started_at, completed_at, error_message, created_at, updated_at
      FROM jobs
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `,
    params,
  );

  return result.rows;
}

export async function getJob(executor: Pool | PoolClient, id: string) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, type, status, tenant_id, subscription_id, correlation_id, scheduled_at, started_at, completed_at, error_message, created_at, updated_at
      FROM jobs
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0] ?? null;
}
