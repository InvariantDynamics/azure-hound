import type { Pool, PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";
import type {
  InvestigationCaseStatus,
  InvestigationCaseType,
  InvestigationScope,
  InvestigationSeedKind,
  InvestigationSeverity,
  SwarmRunRef,
} from "@threat-hound/contracts";

type Executor = Pool | PoolClient;

export interface CreateInvestigationCaseInput {
  readonly id?: string;
  readonly type: InvestigationCaseType;
  readonly severity?: InvestigationSeverity;
  readonly status?: InvestigationCaseStatus;
  readonly title: string;
  readonly description?: string | null;
  readonly ticketId?: string | null;
  readonly scope?: Partial<InvestigationScope>;
  readonly swarmRunRefs?: readonly SwarmRunRef[];
  readonly metadata?: Record<string, unknown>;
}

export interface InvestigationCaseFilters {
  readonly type?: InvestigationCaseType;
  readonly status?: InvestigationCaseStatus;
  readonly ticketId?: string;
  readonly limit?: number;
}

export interface CreateInvestigationSeedInput {
  readonly id?: string;
  readonly caseId: string;
  readonly kind: InvestigationSeedKind;
  readonly value: string;
  readonly source?: string | null;
  readonly metadata?: Record<string, unknown>;
  readonly observedAt?: string;
}

export interface InvestigationSeedFilters {
  readonly caseId?: string;
  readonly kind?: InvestigationSeedKind;
  readonly limit?: number;
}

export async function createInvestigationCase(executor: Executor, input: CreateInvestigationCaseInput): Promise<string> {
  const id = input.id ?? uuidv4();
  await executor.query(
    `
      INSERT INTO investigation_cases (
        id,
        type,
        severity,
        status,
        title,
        description,
        ticket_id,
        scope,
        swarm_run_refs,
        metadata
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb)
    `,
    [
      id,
      input.type,
      input.severity ?? "medium",
      input.status ?? "open",
      input.title,
      input.description ?? null,
      input.ticketId ?? null,
      JSON.stringify(input.scope ?? { providers: [] }),
      JSON.stringify(input.swarmRunRefs ?? []),
      JSON.stringify(input.metadata ?? {}),
    ],
  );
  return id;
}

export async function getInvestigationCaseById(executor: Executor, id: string) {
  const result = await executor.query(
    `
      SELECT id, type, severity, status, title, description, ticket_id, scope, swarm_run_refs, metadata, created_at, updated_at, closed_at
      FROM investigation_cases
      WHERE id = $1
    `,
    [id],
  );
  return result.rows[0] ?? null;
}

export async function listInvestigationCases(executor: Executor, filters: InvestigationCaseFilters = {}) {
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
  if (filters.ticketId) {
    params.push(filters.ticketId);
    where.push(`ticket_id = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const result = await executor.query(
    `
      SELECT id, type, severity, status, title, description, ticket_id, scope, swarm_run_refs, metadata, created_at, updated_at, closed_at
      FROM investigation_cases
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `,
    params,
  );
  return result.rows;
}

export async function createInvestigationSeed(executor: Executor, input: CreateInvestigationSeedInput): Promise<string> {
  const id = input.id ?? uuidv4();
  await executor.query(
    `
      INSERT INTO investigation_seeds (
        id,
        case_id,
        kind,
        value,
        source,
        metadata,
        observed_at
      ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7)
    `,
    [id, input.caseId, input.kind, input.value, input.source ?? null, JSON.stringify(input.metadata ?? {}), input.observedAt ?? new Date().toISOString()],
  );
  return id;
}

export async function listInvestigationSeeds(executor: Executor, filters: InvestigationSeedFilters = {}) {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.caseId) {
    params.push(filters.caseId);
    where.push(`case_id = $${params.length}`);
  }
  if (filters.kind) {
    params.push(filters.kind);
    where.push(`kind = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const result = await executor.query(
    `
      SELECT id, case_id, kind, value, source, metadata, observed_at, created_at
      FROM investigation_seeds
      ${whereSql}
      ORDER BY observed_at DESC
      LIMIT $${params.length}
    `,
    params,
  );
  return result.rows;
}
