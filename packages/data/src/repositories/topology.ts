import type { Pool, PoolClient } from "pg";
import type { TopologyEdge } from "@threat-hound/contracts";

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

export async function deleteEdgesForNodeIds(
  executor: Pool | PoolClient,
  nodeIds: string[],
  edgeTypes?: string[],
): Promise<void> {
  if (nodeIds.length === 0) {
    return;
  }

  const db = getExecutor(executor);
  const params: unknown[] = [nodeIds];
  const filters = ["(from_id = ANY($1) OR to_id = ANY($1))"];

  if (edgeTypes && edgeTypes.length > 0) {
    params.push(edgeTypes);
    filters.push(`type = ANY($${params.length})`);
  }

  await db.query(`DELETE FROM topology_edges WHERE ${filters.join(" AND ")}`, params);
}

export async function upsertEdges(
  executor: Pool | PoolClient,
  edges: TopologyEdge[],
): Promise<void> {
  if (edges.length === 0) {
    return;
  }

  const db = getExecutor(executor);
  const chunkSize = 250;

  for (let offset = 0; offset < edges.length; offset += chunkSize) {
    const chunk = edges.slice(offset, offset + chunkSize);
    const values: string[] = [];
    const params: unknown[] = [];

    for (const edge of chunk) {
      const base = params.length;
      params.push(edge.id, edge.from, edge.to, edge.type, JSON.stringify(edge.attributes ?? {}));
      values.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}::jsonb)`);
    }

    await db.query(
      `
        INSERT INTO topology_edges (id, from_id, to_id, type, attributes)
        VALUES ${values.join(", ")}
        ON CONFLICT (id) DO UPDATE SET
          from_id = EXCLUDED.from_id,
          to_id = EXCLUDED.to_id,
          type = EXCLUDED.type,
          attributes = EXCLUDED.attributes,
          updated_at = NOW()
      `,
      params,
    );
  }
}

export async function listEdgesForNodeIds(
  executor: Pool | PoolClient,
  nodeIds: string[],
  edgeTypes?: string[],
) {
  if (nodeIds.length === 0) {
    return [];
  }

  const db = getExecutor(executor);
  const params: unknown[] = [nodeIds];
  const filters = ["(from_id = ANY($1) OR to_id = ANY($1))"];

  if (edgeTypes && edgeTypes.length > 0) {
    params.push(edgeTypes);
    filters.push(`type = ANY($${params.length})`);
  }

  const result = await db.query(
    `
      SELECT id, from_id, to_id, type, attributes
      FROM topology_edges
      WHERE ${filters.join(" AND ")}
      ORDER BY type ASC, id ASC
    `,
    params,
  );

  return result.rows;
}
