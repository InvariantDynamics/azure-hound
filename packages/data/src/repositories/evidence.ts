import type { Pool, PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";
import type {
  EvidenceConfidence,
  EvidenceEntityKind,
  EvidenceSensitivity,
  EvidenceSource,
  ToolInvocationStatus,
} from "@threat-hound/contracts";

type Executor = Pool | PoolClient;

export interface CreateEvidenceItemInput {
  readonly id?: string;
  readonly caseId: string;
  readonly source: EvidenceSource;
  readonly sourceQueryId?: string | null;
  readonly toolInvocationId?: string | null;
  readonly agentId?: string | null;
  readonly type: string;
  readonly title: string;
  readonly content: Record<string, unknown>;
  readonly summary?: string | null;
  readonly sensitivity?: EvidenceSensitivity;
  readonly confidence?: EvidenceConfidence;
  readonly metadata?: Record<string, unknown>;
  readonly observedAt?: string;
  readonly capturedAt?: string;
}

export interface EvidenceItemFilters {
  readonly caseId?: string;
  readonly source?: EvidenceSource;
  readonly agentId?: string;
  readonly limit?: number;
}

export interface CreateEvidenceEntityInput {
  readonly id?: string;
  readonly evidenceId: string;
  readonly kind: EvidenceEntityKind;
  readonly value: string;
  readonly confidence?: EvidenceConfidence;
  readonly metadata?: Record<string, unknown>;
}

export interface CreateSourceQueryInput {
  readonly id?: string;
  readonly caseId: string;
  readonly source: EvidenceSource;
  readonly query: string;
  readonly parameters?: Record<string, unknown>;
  readonly actor: string;
  readonly resultCount?: number | null;
  readonly executedAt?: string;
}

export interface CreateToolInvocationInput {
  readonly id?: string;
  readonly caseId: string;
  readonly sourceQueryId?: string | null;
  readonly toolName: string;
  readonly toolCategory: EvidenceSource;
  readonly requestedBy: string;
  readonly status: ToolInvocationStatus;
  readonly inputSummary: string;
  readonly outputEvidenceIds?: readonly string[];
  readonly error?: string | null;
  readonly startedAt?: string;
  readonly completedAt?: string | null;
}

export interface ToolInvocationFilters {
  readonly caseId?: string;
  readonly status?: ToolInvocationStatus;
  readonly limit?: number;
}

function now(): string {
  return new Date().toISOString();
}

export async function insertEvidenceItem(executor: Executor, input: CreateEvidenceItemInput): Promise<string> {
  const id = input.id ?? uuidv4();
  await executor.query(
    `
      INSERT INTO evidence_items (
        id,
        case_id,
        source,
        source_query_id,
        tool_invocation_id,
        agent_id,
        type,
        title,
        content,
        summary,
        sensitivity,
        confidence,
        metadata,
        observed_at,
        captured_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13::jsonb,$14,$15)
    `,
    [
      id,
      input.caseId,
      input.source,
      input.sourceQueryId ?? null,
      input.toolInvocationId ?? null,
      input.agentId ?? null,
      input.type,
      input.title,
      JSON.stringify(input.content),
      input.summary ?? null,
      input.sensitivity ?? "internal",
      input.confidence ?? "medium",
      JSON.stringify(input.metadata ?? {}),
      input.observedAt ?? now(),
      input.capturedAt ?? now(),
    ],
  );
  return id;
}

export async function listEvidenceItems(executor: Executor, filters: EvidenceItemFilters = {}) {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.caseId) {
    params.push(filters.caseId);
    where.push(`case_id = $${params.length}`);
  }
  if (filters.source) {
    params.push(filters.source);
    where.push(`source = $${params.length}`);
  }
  if (filters.agentId) {
    params.push(filters.agentId);
    where.push(`agent_id = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const result = await executor.query(
    `
      SELECT id, case_id, source, source_query_id, tool_invocation_id, agent_id, type, title, content, summary, sensitivity, confidence, metadata, observed_at, captured_at
      FROM evidence_items
      ${whereSql}
      ORDER BY captured_at DESC
      LIMIT $${params.length}
    `,
    params,
  );
  return result.rows;
}

export async function insertEvidenceEntity(executor: Executor, input: CreateEvidenceEntityInput): Promise<string> {
  const id = input.id ?? uuidv4();
  await executor.query(
    `
      INSERT INTO evidence_entities (id, evidence_id, kind, value, confidence, metadata)
      VALUES ($1,$2,$3,$4,$5,$6::jsonb)
    `,
    [id, input.evidenceId, input.kind, input.value, input.confidence ?? "medium", JSON.stringify(input.metadata ?? {})],
  );
  return id;
}

export async function listEvidenceEntities(executor: Executor, evidenceId: string) {
  const result = await executor.query(
    `
      SELECT id, evidence_id, kind, value, confidence, metadata, created_at
      FROM evidence_entities
      WHERE evidence_id = $1
      ORDER BY created_at ASC
    `,
    [evidenceId],
  );
  return result.rows;
}

export async function insertSourceQuery(executor: Executor, input: CreateSourceQueryInput): Promise<string> {
  const id = input.id ?? uuidv4();
  await executor.query(
    `
      INSERT INTO source_queries (id, case_id, source, query, parameters, actor, result_count, executed_at)
      VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)
    `,
    [id, input.caseId, input.source, input.query, JSON.stringify(input.parameters ?? {}), input.actor, input.resultCount ?? null, input.executedAt ?? now()],
  );
  return id;
}

export async function insertToolInvocation(executor: Executor, input: CreateToolInvocationInput): Promise<string> {
  const id = input.id ?? uuidv4();
  await executor.query(
    `
      INSERT INTO tool_invocations (id, case_id, source_query_id, tool_name, tool_category, requested_by, status, input_summary, output_evidence_ids, error, started_at, completed_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12)
    `,
    [
      id,
      input.caseId,
      input.sourceQueryId ?? null,
      input.toolName,
      input.toolCategory,
      input.requestedBy,
      input.status,
      input.inputSummary,
      JSON.stringify(input.outputEvidenceIds ?? []),
      input.error ?? null,
      input.startedAt ?? now(),
      input.completedAt ?? null,
    ],
  );
  return id;
}

export async function listToolInvocations(executor: Executor, filters: ToolInvocationFilters = {}) {
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.caseId) {
    params.push(filters.caseId);
    where.push(`case_id = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const result = await executor.query(
    `
      SELECT id, case_id, source_query_id, tool_name, tool_category, requested_by, status, input_summary, output_evidence_ids, error, started_at, completed_at
      FROM tool_invocations
      ${whereSql}
      ORDER BY started_at DESC
      LIMIT $${params.length}
    `,
    params,
  );
  return result.rows;
}
