import type { Pool, PoolClient } from "pg";
import type { CatalogResource } from "@threat-hound/contracts";

export type ResourceQueryFilters = {
  subscriptionId?: string;
  resourceType?: string;
  resourceGroup?: string;
  location?: string;
  tagKey?: string;
  tagValue?: string;
  search?: string;
  page?: number;
  pageSize?: number;
};

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

function buildResourceWhere(filters: ResourceQueryFilters): { where: string[]; params: unknown[] } {
  const where: string[] = ["is_deleted = FALSE"];
  const params: unknown[] = [];

  if (filters.subscriptionId) {
    params.push(filters.subscriptionId.toLowerCase());
    where.push(`subscription_id = $${params.length}`);
  }

  if (filters.resourceType) {
    params.push(filters.resourceType.toLowerCase());
    where.push(`type = $${params.length}`);
  }

  if (filters.resourceGroup) {
    params.push(filters.resourceGroup.toLowerCase());
    where.push(`COALESCE(resource_group, 'ungrouped') = $${params.length}`);
  }

  if (filters.location) {
    params.push(filters.location.toLowerCase());
    where.push(`location = $${params.length}`);
  }

  if (filters.tagKey) {
    const key = filters.tagKey.toLowerCase();
    if (filters.tagValue) {
      params.push(key, filters.tagValue);
      where.push(`tags ->> $${params.length - 1} = $${params.length}`);
    } else {
      params.push(key);
      where.push(`tags ? $${params.length}`);
    }
  }

  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    where.push(`(LOWER(name) LIKE $${params.length} OR LOWER(id) LIKE $${params.length})`);
  }

  return { where, params };
}

export async function upsertResource(
  executor: Pool | PoolClient,
  resource: CatalogResource & { properties?: Record<string, unknown> },
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `
      INSERT INTO resources (
        id,
        tenant_id,
        subscription_id,
        resource_group,
        type,
        name,
        location,
        tags,
        properties_hash,
        properties,
        first_seen_at,
        last_seen_at,
        is_deleted,
        updated_at
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10::jsonb,$11,$12,$13,NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        tenant_id = EXCLUDED.tenant_id,
        subscription_id = EXCLUDED.subscription_id,
        resource_group = EXCLUDED.resource_group,
        type = EXCLUDED.type,
        name = EXCLUDED.name,
        location = EXCLUDED.location,
        tags = EXCLUDED.tags,
        properties_hash = EXCLUDED.properties_hash,
        properties = EXCLUDED.properties,
        last_seen_at = EXCLUDED.last_seen_at,
        is_deleted = EXCLUDED.is_deleted,
        updated_at = NOW()
    `,
    [
      resource.id,
      resource.tenantId,
      resource.subscriptionId,
      resource.resourceGroup ?? null,
      resource.type,
      resource.name,
      resource.location,
      JSON.stringify(resource.tags),
      resource.propertiesHash,
      JSON.stringify(resource.properties ?? {}),
      resource.firstSeenAt,
      resource.lastSeenAt,
      resource.isDeleted,
    ],
  );
}

export async function upsertResourceGroup(
  executor: Pool | PoolClient,
  resourceGroup: {
    id: string;
    subscriptionId: string;
    name: string;
    location?: string | null;
  },
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `
      INSERT INTO resource_groups (id, subscription_id, name, location, updated_at)
      VALUES ($1, $2, $3, $4, NOW())
      ON CONFLICT (id) DO UPDATE SET
        subscription_id = EXCLUDED.subscription_id,
        name = EXCLUDED.name,
        location = EXCLUDED.location,
        updated_at = NOW()
    `,
    [
      resourceGroup.id,
      resourceGroup.subscriptionId.toLowerCase(),
      resourceGroup.name.toLowerCase(),
      resourceGroup.location?.toLowerCase() ?? null,
    ],
  );
}

export async function insertResourceSnapshot(
  executor: Pool | PoolClient,
  resourceId: string,
  payload: Record<string, unknown>,
  observedAt: string,
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `INSERT INTO resource_snapshots (resource_id, observed_at, payload) VALUES ($1, $2, $3::jsonb)`,
    [resourceId, observedAt, JSON.stringify(payload)],
  );
}

export async function upsertResourceTags(
  executor: Pool | PoolClient,
  resourceId: string,
  tags: Record<string, string>,
  observedAt: string,
): Promise<void> {
  const db = getExecutor(executor);
  for (const [key, value] of Object.entries(tags)) {
    await db.query(
      `
      INSERT INTO tags (resource_id, key, value, observed_at)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (resource_id, key, observed_at)
      DO UPDATE SET value = EXCLUDED.value
    `,
      [resourceId, key, value, observedAt],
    );
  }
}

export async function listResources(executor: Pool | PoolClient, filters: ResourceQueryFilters) {
  const db = getExecutor(executor);
  const { where, params } = buildResourceWhere(filters);

  const pageSize = Math.min(filters.pageSize ?? 50, 10_000);
  const page = Math.max(filters.page ?? 1, 1);
  const offset = (page - 1) * pageSize;

  params.push(pageSize, offset);

  const query = `
    SELECT id, tenant_id, subscription_id, resource_group, type, name, location, tags, first_seen_at, last_seen_at, is_deleted
    FROM resources
    WHERE ${where.join(" AND ")}
    ORDER BY subscription_id ASC, COALESCE(resource_group, '') ASC, name ASC, type ASC
    LIMIT $${params.length - 1}
    OFFSET $${params.length}
  `;

  const result = await db.query(query, params);
  return result.rows;
}

export async function countResources(executor: Pool | PoolClient, filters: ResourceQueryFilters): Promise<number> {
  const db = getExecutor(executor);
  const { where, params } = buildResourceWhere(filters);

  const result = await db.query(
    `SELECT COUNT(*)::int AS count FROM resources WHERE ${where.join(" AND ")}`,
    params,
  );

  return Number(result.rows[0]?.count ?? 0);
}

export async function listResourceGroupSummaries(executor: Pool | PoolClient, filters: ResourceQueryFilters) {
  const db = getExecutor(executor);
  const { where, params } = buildResourceWhere(filters);
  const pageSize = Math.min(filters.pageSize ?? 50, 500);
  const page = Math.max(filters.page ?? 1, 1);
  const offset = (page - 1) * pageSize;

  params.push(pageSize, offset);

  const result = await db.query(
    `
      SELECT
        subscription_id,
        COALESCE(resource_group, 'ungrouped') AS resource_group,
        MIN(location) AS location,
        COUNT(*)::int AS resource_count
      FROM resources
      WHERE ${where.join(" AND ")}
      GROUP BY subscription_id, COALESCE(resource_group, 'ungrouped')
      ORDER BY resource_count DESC, subscription_id ASC, resource_group ASC
      LIMIT $${params.length - 1}
      OFFSET $${params.length}
    `,
    params,
  );

  return result.rows;
}

export async function countResourceGroups(executor: Pool | PoolClient, filters: ResourceQueryFilters): Promise<number> {
  const db = getExecutor(executor);
  const { where, params } = buildResourceWhere(filters);
  const result = await db.query(
    `
      SELECT COUNT(*)::int AS count
      FROM (
        SELECT 1
        FROM resources
        WHERE ${where.join(" AND ")}
        GROUP BY subscription_id, COALESCE(resource_group, 'ungrouped')
      ) groups
    `,
    params,
  );

  return Number(result.rows[0]?.count ?? 0);
}

export async function getResourceById(executor: Pool | PoolClient, id: string) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, tenant_id, subscription_id, resource_group, type, name, location, tags, properties, first_seen_at, last_seen_at, is_deleted
      FROM resources
      WHERE id = $1
    `,
    [id.toLowerCase()],
  );

  return result.rows[0] ?? null;
}

export async function getResourcesByIds(executor: Pool | PoolClient, ids: string[]) {
  if (ids.length === 0) {
    return [];
  }

  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT id, tenant_id, subscription_id, resource_group, type, name, location, tags, properties, first_seen_at, last_seen_at, is_deleted
      FROM resources
      WHERE id = ANY($1)
    `,
    [ids.map((id) => id.toLowerCase())],
  );

  return result.rows;
}
