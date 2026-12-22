import type { Pool, PoolClient } from "pg";
import { v4 as uuidv4 } from "uuid";

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

export type CreatePortalEntryInput = {
  id?: string;
  key: string;
  title: string;
  provider: string;
  category: string;
  urlTemplate: string;
  persona?: string | null;
  requiredRoles?: string[];
  requiredPimRoles?: string[];
  tags?: string[];
};

export type UpdatePortalEntryInput = {
  key?: string;
  title?: string;
  provider?: string;
  category?: string;
  urlTemplate?: string;
  persona?: string | null;
  requiredRoles?: string[];
  requiredPimRoles?: string[];
  tags?: string[];
};

export type PortalEntryFilters = {
  key?: string;
  provider?: string;
  category?: string;
  search?: string;
  limit?: number;
};

export async function createPortalEntry(
  executor: Pool | PoolClient,
  input: CreatePortalEntryInput,
): Promise<string> {
  const db = getExecutor(executor);
  const id = input.id ?? uuidv4();

  await db.query(
    `
      INSERT INTO portal_entries (
        id,
        key,
        title,
        provider,
        category,
        url_template,
        persona,
        required_roles,
        required_pim_roles,
        tags
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb)
    `,
    [
      id,
      input.key.toLowerCase(),
      input.title,
      input.provider.toLowerCase(),
      input.category.toLowerCase(),
      input.urlTemplate,
      input.persona ?? null,
      JSON.stringify(input.requiredRoles ?? []),
      JSON.stringify(input.requiredPimRoles ?? []),
      JSON.stringify(input.tags ?? []),
    ],
  );

  return id;
}

export async function getPortalEntryById(executor: Pool | PoolClient, id: string) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, key, title, provider, category, url_template, persona, required_roles, required_pim_roles, tags, created_at, updated_at
      FROM portal_entries
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0] ?? null;
}

export async function getPortalEntryByKey(executor: Pool | PoolClient, key: string) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, key, title, provider, category, url_template, persona, required_roles, required_pim_roles, tags, created_at, updated_at
      FROM portal_entries
      WHERE key = $1
    `,
    [key.toLowerCase()],
  );

  return result.rows[0] ?? null;
}

export async function listPortalEntries(
  executor: Pool | PoolClient,
  filters: PortalEntryFilters = {},
) {
  const db = getExecutor(executor);
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.key) {
    params.push(filters.key.toLowerCase());
    where.push(`key = $${params.length}`);
  }

  if (filters.provider) {
    params.push(filters.provider.toLowerCase());
    where.push(`provider = $${params.length}`);
  }

  if (filters.category) {
    params.push(filters.category.toLowerCase());
    where.push(`category = $${params.length}`);
  }

  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    where.push(`(LOWER(key) LIKE $${params.length} OR LOWER(title) LIKE $${params.length})`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const result = await db.query(
    `
      SELECT id, key, title, provider, category, url_template, persona, required_roles, required_pim_roles, tags, created_at, updated_at
      FROM portal_entries
      ${whereSql}
      ORDER BY provider ASC, category ASC, key ASC
      LIMIT $${params.length}
    `,
    params,
  );

  return result.rows;
}

export async function updatePortalEntry(
  executor: Pool | PoolClient,
  id: string,
  patch: UpdatePortalEntryInput,
): Promise<boolean> {
  const db = getExecutor(executor);
  const sets: string[] = [];
  const params: unknown[] = [];

  if (patch.key !== undefined) {
    params.push(patch.key.toLowerCase());
    sets.push(`key = $${params.length}`);
  }

  if (patch.title !== undefined) {
    params.push(patch.title);
    sets.push(`title = $${params.length}`);
  }

  if (patch.provider !== undefined) {
    params.push(patch.provider.toLowerCase());
    sets.push(`provider = $${params.length}`);
  }

  if (patch.category !== undefined) {
    params.push(patch.category.toLowerCase());
    sets.push(`category = $${params.length}`);
  }

  if (patch.urlTemplate !== undefined) {
    params.push(patch.urlTemplate);
    sets.push(`url_template = $${params.length}`);
  }

  if (patch.persona !== undefined) {
    params.push(patch.persona);
    sets.push(`persona = $${params.length}`);
  }

  if (patch.requiredRoles !== undefined) {
    params.push(JSON.stringify(patch.requiredRoles));
    sets.push(`required_roles = $${params.length}::jsonb`);
  }

  if (patch.requiredPimRoles !== undefined) {
    params.push(JSON.stringify(patch.requiredPimRoles));
    sets.push(`required_pim_roles = $${params.length}::jsonb`);
  }

  if (patch.tags !== undefined) {
    params.push(JSON.stringify(patch.tags));
    sets.push(`tags = $${params.length}::jsonb`);
  }

  if (sets.length === 0) {
    return false;
  }

  params.push(id);
  const result = await db.query(
    `
      UPDATE portal_entries
      SET ${sets.join(", ")}, updated_at = NOW()
      WHERE id = $${params.length}
    `,
    params,
  );

  return (result.rowCount ?? 0) > 0;
}

export async function deletePortalEntry(executor: Pool | PoolClient, id: string): Promise<boolean> {
  const db = getExecutor(executor);
  const result = await db.query(`DELETE FROM portal_entries WHERE id = $1`, [id]);
  return (result.rowCount ?? 0) > 0;
}
