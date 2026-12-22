import type { Pool, PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

export type ProviderAccountFilters = {
  provider?: string;
  tenantId?: string;
  accountId?: string;
  limit?: number;
};

export type CreateProviderAccountInput = {
  id?: string;
  provider: string;
  accountId: string;
  tenantId?: string | null;
  displayName?: string | null;
  metadata?: Record<string, unknown>;
};

export type UpdateProviderAccountInput = {
  provider?: string;
  accountId?: string;
  tenantId?: string | null;
  displayName?: string | null;
  metadata?: Record<string, unknown>;
};

export async function createProviderAccount(
  executor: Pool | PoolClient,
  input: CreateProviderAccountInput,
): Promise<string> {
  const db = getExecutor(executor);
  const id = input.id ?? uuidv4();

  await db.query(
    `
      INSERT INTO provider_accounts (
        id,
        provider,
        account_id,
        tenant_id,
        display_name,
        metadata
      ) VALUES ($1,$2,$3,$4,$5,$6::jsonb)
    `,
    [
      id,
      input.provider.toLowerCase(),
      input.accountId,
      input.tenantId ?? null,
      input.displayName ?? null,
      JSON.stringify(input.metadata ?? {}),
    ],
  );

  return id;
}

export async function listProviderAccounts(
  executor: Pool | PoolClient,
  filters: ProviderAccountFilters = {},
) {
  const db = getExecutor(executor);
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.provider) {
    params.push(filters.provider.toLowerCase());
    where.push(`provider = $${params.length}`);
  }

  if (filters.tenantId) {
    params.push(filters.tenantId);
    where.push(`tenant_id = $${params.length}`);
  }

  if (filters.accountId) {
    params.push(filters.accountId);
    where.push(`account_id = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const result = await db.query(
    `
      SELECT id, provider, account_id, tenant_id, display_name, metadata, created_at
      FROM provider_accounts
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `,
    params,
  );

  return result.rows;
}

export async function getProviderAccountById(executor: Pool | PoolClient, id: string) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, provider, account_id, tenant_id, display_name, metadata, created_at
      FROM provider_accounts
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0] ?? null;
}

export async function updateProviderAccount(
  executor: Pool | PoolClient,
  id: string,
  patch: UpdateProviderAccountInput,
): Promise<boolean> {
  const db = getExecutor(executor);
  const sets: string[] = [];
  const params: unknown[] = [];

  if (patch.provider !== undefined) {
    params.push(patch.provider.toLowerCase());
    sets.push(`provider = $${params.length}`);
  }

  if (patch.accountId !== undefined) {
    params.push(patch.accountId);
    sets.push(`account_id = $${params.length}`);
  }

  if (patch.tenantId !== undefined) {
    params.push(patch.tenantId);
    sets.push(`tenant_id = $${params.length}`);
  }

  if (patch.displayName !== undefined) {
    params.push(patch.displayName);
    sets.push(`display_name = $${params.length}`);
  }

  if (patch.metadata !== undefined) {
    params.push(JSON.stringify(patch.metadata));
    sets.push(`metadata = $${params.length}::jsonb`);
  }

  if (sets.length === 0) {
    return false;
  }

  params.push(id);
  const result = await db.query(
    `
      UPDATE provider_accounts
      SET ${sets.join(", ")}
      WHERE id = $${params.length}
    `,
    params,
  );

  return (result.rowCount ?? 0) > 0;
}

export async function deleteProviderAccount(executor: Pool | PoolClient, id: string): Promise<boolean> {
  const db = getExecutor(executor);
  const result = await db.query(`DELETE FROM provider_accounts WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}

export type ProviderResourceFilters = {
  provider?: string;
  accountId?: string;
  externalId?: string;
  resourceType?: string;
  isDeleted?: boolean;
  limit?: number;
};

export type UpsertProviderResourceInput = {
  id: string;
  provider: string;
  externalId: string;
  accountId: string;
  tenantId?: string | null;
  subscriptionId?: string | null;
  zoneId?: string | null;
  resourceGroup?: string | null;
  type: string;
  name: string;
  region?: string | null;
  tags?: Record<string, string>;
  raw?: Record<string, unknown> | null;
  firstSeenAt: string;
  lastSeenAt: string;
  isDeleted?: boolean;
};

export async function upsertProviderResource(
  executor: Pool | PoolClient,
  resource: UpsertProviderResourceInput,
): Promise<void> {
  const db = getExecutor(executor);

  await db.query(
    `
      INSERT INTO provider_resources (
        id,
        provider,
        external_id,
        account_id,
        tenant_id,
        subscription_id,
        zone_id,
        resource_group,
        type,
        name,
        region,
        tags,
        raw,
        first_seen_at,
        last_seen_at,
        is_deleted,
        updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15,$16,NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        provider = EXCLUDED.provider,
        external_id = EXCLUDED.external_id,
        account_id = EXCLUDED.account_id,
        tenant_id = EXCLUDED.tenant_id,
        subscription_id = EXCLUDED.subscription_id,
        zone_id = EXCLUDED.zone_id,
        resource_group = EXCLUDED.resource_group,
        type = EXCLUDED.type,
        name = EXCLUDED.name,
        region = EXCLUDED.region,
        tags = EXCLUDED.tags,
        raw = EXCLUDED.raw,
        first_seen_at = EXCLUDED.first_seen_at,
        last_seen_at = EXCLUDED.last_seen_at,
        is_deleted = EXCLUDED.is_deleted,
        updated_at = NOW()
    `,
    [
      resource.id,
      resource.provider.toLowerCase(),
      resource.externalId,
      resource.accountId,
      resource.tenantId ?? null,
      resource.subscriptionId ?? null,
      resource.zoneId ?? null,
      resource.resourceGroup ?? null,
      resource.type,
      resource.name,
      resource.region ?? null,
      JSON.stringify(resource.tags ?? {}),
      JSON.stringify(resource.raw ?? null),
      resource.firstSeenAt,
      resource.lastSeenAt,
      resource.isDeleted ?? false,
    ],
  );
}

export async function listProviderResources(
  executor: Pool | PoolClient,
  filters: ProviderResourceFilters = {},
) {
  const db = getExecutor(executor);
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.provider) {
    params.push(filters.provider.toLowerCase());
    where.push(`provider = $${params.length}`);
  }

  if (filters.accountId) {
    params.push(filters.accountId);
    where.push(`account_id = $${params.length}`);
  }

  if (filters.externalId) {
    params.push(filters.externalId);
    where.push(`external_id = $${params.length}`);
  }

  if (filters.resourceType) {
    params.push(filters.resourceType);
    where.push(`type = $${params.length}`);
  }

  if (filters.isDeleted !== undefined) {
    params.push(filters.isDeleted);
    where.push(`is_deleted = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const result = await db.query(
    `
      SELECT id, provider, external_id, account_id, tenant_id, subscription_id, zone_id, resource_group, type, name, region, tags, raw, first_seen_at, last_seen_at, is_deleted, created_at, updated_at
      FROM provider_resources
      ${whereSql}
      ORDER BY updated_at DESC, created_at DESC
      LIMIT $${params.length}
    `,
    params,
  );

  return result.rows;
}

export async function getProviderResourceById(executor: Pool | PoolClient, id: string) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, provider, external_id, account_id, tenant_id, subscription_id, zone_id, resource_group, type, name, region, tags, raw, first_seen_at, last_seen_at, is_deleted, created_at, updated_at
      FROM provider_resources
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0] ?? null;
}

export async function deleteProviderResource(executor: Pool | PoolClient, id: string): Promise<boolean> {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      UPDATE provider_resources
      SET is_deleted = TRUE, updated_at = NOW()
      WHERE id = $1
    `,
    [id],
  );

  return (result.rowCount ?? 0) > 0;
}

export type ProviderFindingFilters = {
  provider?: string;
  accountId?: string;
  resourceExternalId?: string;
  findingKey?: string;
  severity?: string;
  status?: string;
  limit?: number;
};

export type UpsertProviderFindingInput = {
  id: string;
  provider: string;
  accountId: string;
  resourceExternalId: string;
  findingKey: string;
  title: string;
  severity: string;
  status: string;
  evidenceIds?: string[];
  remediationIds?: string[];
  firstSeenAt: string;
  observedAt: string;
};

export async function upsertProviderFinding(
  executor: Pool | PoolClient,
  finding: UpsertProviderFindingInput,
): Promise<void> {
  const db = getExecutor(executor);

  await db.query(
    `
      INSERT INTO provider_findings (
        id,
        provider,
        account_id,
        resource_external_id,
        finding_key,
        title,
        severity,
        status,
        evidence_ids,
        remediation_ids,
        first_seen_at,
        observed_at,
        updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        provider = EXCLUDED.provider,
        account_id = EXCLUDED.account_id,
        resource_external_id = EXCLUDED.resource_external_id,
        finding_key = EXCLUDED.finding_key,
        title = EXCLUDED.title,
        severity = EXCLUDED.severity,
        status = EXCLUDED.status,
        evidence_ids = EXCLUDED.evidence_ids,
        remediation_ids = EXCLUDED.remediation_ids,
        first_seen_at = EXCLUDED.first_seen_at,
        observed_at = EXCLUDED.observed_at,
        updated_at = NOW()
    `,
    [
      finding.id,
      finding.provider.toLowerCase(),
      finding.accountId,
      finding.resourceExternalId,
      finding.findingKey,
      finding.title,
      finding.severity,
      finding.status,
      JSON.stringify(finding.evidenceIds ?? []),
      JSON.stringify(finding.remediationIds ?? []),
      finding.firstSeenAt,
      finding.observedAt,
    ],
  );
}

export async function listProviderFindings(
  executor: Pool | PoolClient,
  filters: ProviderFindingFilters = {},
) {
  const db = getExecutor(executor);
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.provider) {
    params.push(filters.provider.toLowerCase());
    where.push(`provider = $${params.length}`);
  }

  if (filters.accountId) {
    params.push(filters.accountId);
    where.push(`account_id = $${params.length}`);
  }

  if (filters.resourceExternalId) {
    params.push(filters.resourceExternalId);
    where.push(`resource_external_id = $${params.length}`);
  }

  if (filters.findingKey) {
    params.push(filters.findingKey);
    where.push(`finding_key = $${params.length}`);
  }

  if (filters.severity) {
    params.push(filters.severity);
    where.push(`severity = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    where.push(`status = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const result = await db.query(
    `
      SELECT id, provider, account_id, resource_external_id, finding_key, title, severity, status, evidence_ids, remediation_ids, first_seen_at, observed_at, created_at, updated_at
      FROM provider_findings
      ${whereSql}
      ORDER BY observed_at DESC, updated_at DESC
      LIMIT $${params.length}
    `,
    params,
  );

  return result.rows;
}

export async function getProviderFindingById(executor: Pool | PoolClient, id: string) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, provider, account_id, resource_external_id, finding_key, title, severity, status, evidence_ids, remediation_ids, first_seen_at, observed_at, created_at, updated_at
      FROM provider_findings
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0] ?? null;
}

export async function updateProviderFindingStatus(
  executor: Pool | PoolClient,
  id: string,
  status: string,
): Promise<boolean> {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      UPDATE provider_findings
      SET status = $2, updated_at = NOW()
      WHERE id = $1
    `,
    [id, status],
  );

  return (result.rowCount ?? 0) > 0;
}

export async function deleteProviderFinding(executor: Pool | PoolClient, id: string): Promise<boolean> {
  const db = getExecutor(executor);
  const result = await db.query(`DELETE FROM provider_findings WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}

const PLAINTEXT_SECRET_FIELDS = new Set([
  "secret",
  "secretValue",
  "clientSecret",
  "apiKey",
  "apiToken",
  "password",
  "token",
]);

function assertSecretRefOnly(input: Record<string, unknown>): void {
  for (const key of Object.keys(input)) {
    if (PLAINTEXT_SECRET_FIELDS.has(key)) {
      throw new Error(`plaintext credential field '${key}' is not allowed; use secretRef`);
    }
  }
}

export type CreateProviderCredentialInput = {
  id?: string;
  provider: string;
  profileType: string;
  displayName?: string | null;
  tenantId?: string | null;
  accountId?: string | null;
  scopes?: string[];
  secretRef: string;
  createdBy?: string | null;
  expiresAt?: string | null;
};

export type ProviderCredentialFilters = {
  provider?: string;
  profileType?: string;
  tenantId?: string;
  accountId?: string;
  limit?: number;
};

export async function createProviderCredential(
  executor: Pool | PoolClient,
  input: CreateProviderCredentialInput & Record<string, unknown>,
): Promise<string> {
  assertSecretRefOnly(input);

  const db = getExecutor(executor);
  const id = input.id ?? uuidv4();

  await db.query(
    `
      INSERT INTO provider_credentials (
        id,
        provider,
        profile_type,
        display_name,
        tenant_id,
        account_id,
        scopes,
        secret_ref,
        created_by,
        expires_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10)
    `,
    [
      id,
      input.provider.toLowerCase(),
      input.profileType,
      input.displayName ?? null,
      input.tenantId ?? null,
      input.accountId ?? null,
      JSON.stringify(input.scopes ?? []),
      input.secretRef,
      input.createdBy ?? null,
      input.expiresAt ?? null,
    ],
  );

  return id;
}

export async function listProviderCredentials(
  executor: Pool | PoolClient,
  filters: ProviderCredentialFilters = {},
) {
  const db = getExecutor(executor);
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.provider) {
    params.push(filters.provider.toLowerCase());
    where.push(`provider = $${params.length}`);
  }

  if (filters.profileType) {
    params.push(filters.profileType);
    where.push(`profile_type = $${params.length}`);
  }

  if (filters.tenantId) {
    params.push(filters.tenantId);
    where.push(`tenant_id = $${params.length}`);
  }

  if (filters.accountId) {
    params.push(filters.accountId);
    where.push(`account_id = $${params.length}`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const result = await db.query(
    `
      SELECT id, provider, profile_type, display_name, tenant_id, account_id, scopes, secret_ref, created_by, created_at, expires_at
      FROM provider_credentials
      ${whereSql}
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `,
    params,
  );

  return result.rows;
}

export async function getProviderCredentialById(executor: Pool | PoolClient, id: string) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, provider, profile_type, display_name, tenant_id, account_id, scopes, secret_ref, created_by, created_at, expires_at
      FROM provider_credentials
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0] ?? null;
}

export async function rotateProviderCredentialSecretRef(
  executor: Pool | PoolClient,
  id: string,
  secretRef: string,
  expiresAt?: string | null,
): Promise<boolean> {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      UPDATE provider_credentials
      SET secret_ref = $2, expires_at = $3
      WHERE id = $1
    `,
    [id, secretRef, expiresAt ?? null],
  );

  return (result.rowCount ?? 0) > 0;
}

export async function deleteProviderCredential(executor: Pool | PoolClient, id: string): Promise<boolean> {
  const db = getExecutor(executor);
  const result = await db.query(`DELETE FROM provider_credentials WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}
