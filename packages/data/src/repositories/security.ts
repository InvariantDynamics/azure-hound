import type { Pool, PoolClient } from "pg";
import type { SecurityFinding, SecurityScore } from "@threat-hound/contracts";

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

export async function clearSecuritySnapshot(
  executor: Pool | PoolClient,
  subscriptionId: string,
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(`DELETE FROM security_findings WHERE subscription_id = $1`, [subscriptionId.toLowerCase()]);
  await db.query(`DELETE FROM security_scores WHERE subscription_id = $1`, [subscriptionId.toLowerCase()]);
}

export async function upsertSecurityScore(
  executor: Pool | PoolClient,
  score: SecurityScore,
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `
      INSERT INTO security_scores (
        subscription_id,
        source,
        current_score,
        max_score,
        percentage,
        observed_at,
        updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,NOW())
      ON CONFLICT (subscription_id, source) DO UPDATE SET
        current_score = EXCLUDED.current_score,
        max_score = EXCLUDED.max_score,
        percentage = EXCLUDED.percentage,
        observed_at = EXCLUDED.observed_at,
        updated_at = NOW()
    `,
    [
      score.subscriptionId.toLowerCase(),
      score.source,
      score.currentScore,
      score.maxScore,
      score.percentage,
      score.observedAt,
    ],
  );
}

export async function upsertSecurityFinding(
  executor: Pool | PoolClient,
  finding: SecurityFinding,
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `
      INSERT INTO security_findings (
        id,
        subscription_id,
        resource_id,
        resource_group,
        resource_name,
        category,
        source,
        severity,
        status,
        title,
        description,
        recommendation,
        metadata,
        observed_at,
        updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,NOW())
      ON CONFLICT (id) DO UPDATE SET
        subscription_id = EXCLUDED.subscription_id,
        resource_id = EXCLUDED.resource_id,
        resource_group = EXCLUDED.resource_group,
        resource_name = EXCLUDED.resource_name,
        category = EXCLUDED.category,
        source = EXCLUDED.source,
        severity = EXCLUDED.severity,
        status = EXCLUDED.status,
        title = EXCLUDED.title,
        description = EXCLUDED.description,
        recommendation = EXCLUDED.recommendation,
        metadata = EXCLUDED.metadata,
        observed_at = EXCLUDED.observed_at,
        updated_at = NOW()
    `,
    [
      finding.id,
      finding.subscriptionId.toLowerCase(),
      finding.resourceId,
      finding.resourceGroup?.toLowerCase() ?? null,
      finding.resourceName,
      finding.category,
      finding.source,
      finding.severity,
      finding.status,
      finding.title,
      finding.description,
      finding.recommendation,
      JSON.stringify(finding.metadata ?? {}),
      finding.observedAt,
    ],
  );
}

export async function listSecurityFindings(
  executor: Pool | PoolClient,
  filters: {
    subscriptionId?: string;
    severity?: string;
    category?: string;
    source?: string;
    search?: string;
    limit?: number;
  },
) {
  const db = getExecutor(executor);
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.subscriptionId) {
    params.push(filters.subscriptionId.toLowerCase());
    where.push(`subscription_id = $${params.length}`);
  }

  if (filters.severity) {
    params.push(filters.severity);
    where.push(`severity = $${params.length}`);
  }

  if (filters.category) {
    params.push(filters.category);
    where.push(`category = $${params.length}`);
  }

  if (filters.source) {
    params.push(filters.source);
    where.push(`source = $${params.length}`);
  }

  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    where.push(`(LOWER(title) LIKE $${params.length} OR LOWER(COALESCE(resource_name, '')) LIKE $${params.length} OR LOWER(COALESCE(resource_group, '')) LIKE $${params.length})`);
  }

  params.push(Math.min(filters.limit ?? 100, 5_000));
  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const result = await db.query(
    `
      SELECT id, subscription_id, resource_id, resource_group, resource_name, category, source, severity, status, title, description, recommendation, metadata, observed_at
      FROM security_findings
      ${whereSql}
      ORDER BY
        CASE severity
          WHEN 'Critical' THEN 5
          WHEN 'High' THEN 4
          WHEN 'Medium' THEN 3
          WHEN 'Low' THEN 2
          WHEN 'Informational' THEN 1
          ELSE 0
        END DESC,
        observed_at DESC,
        title ASC
      LIMIT $${params.length}
    `,
    params,
  );

  return result.rows;
}

export async function countSecurityFindings(
  executor: Pool | PoolClient,
  filters: {
    subscriptionId?: string;
    severity?: string;
    category?: string;
    source?: string;
    search?: string;
  },
): Promise<number> {
  const db = getExecutor(executor);
  const where: string[] = [];
  const params: unknown[] = [];

  if (filters.subscriptionId) {
    params.push(filters.subscriptionId.toLowerCase());
    where.push(`subscription_id = $${params.length}`);
  }

  if (filters.severity) {
    params.push(filters.severity);
    where.push(`severity = $${params.length}`);
  }

  if (filters.category) {
    params.push(filters.category);
    where.push(`category = $${params.length}`);
  }

  if (filters.source) {
    params.push(filters.source);
    where.push(`source = $${params.length}`);
  }

  if (filters.search) {
    params.push(`%${filters.search.toLowerCase()}%`);
    where.push(`(LOWER(title) LIKE $${params.length} OR LOWER(COALESCE(resource_name, '')) LIKE $${params.length} OR LOWER(COALESCE(resource_group, '')) LIKE $${params.length})`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const result = await db.query(
    `SELECT COUNT(*)::int AS count FROM security_findings ${whereSql}`,
    params,
  );

  return Number(result.rows[0]?.count ?? 0);
}

export async function listSecurityScores(
  executor: Pool | PoolClient,
  subscriptionId?: string,
) {
  const db = getExecutor(executor);
  const result = subscriptionId
    ? await db.query(
        `
          SELECT subscription_id, source, current_score, max_score, percentage, observed_at
          FROM security_scores
          WHERE subscription_id = $1
          ORDER BY percentage DESC NULLS LAST, source ASC
        `,
        [subscriptionId.toLowerCase()],
      )
    : await db.query(
        `
          SELECT subscription_id, source, current_score, max_score, percentage, observed_at
          FROM security_scores
          ORDER BY percentage DESC NULLS LAST, subscription_id ASC, source ASC
        `,
      );

  return result.rows;
}

export async function getSecurityOverview(
  executor: Pool | PoolClient,
  subscriptionId?: string,
) {
  const db = getExecutor(executor);
  const params: unknown[] = [];
  const where = subscriptionId ? "WHERE subscription_id = $1" : "";

  if (subscriptionId) {
    params.push(subscriptionId.toLowerCase());
  }

  const [severityResult, categoryResult, scoreResult, subscriptionResult] = await Promise.all([
    db.query(
      `
        SELECT severity, COUNT(*)::int AS count
        FROM security_findings
        ${where}
        GROUP BY severity
      `,
      params,
    ),
    db.query(
      `
        SELECT
          category,
          COUNT(*)::int AS count,
          COUNT(DISTINCT COALESCE(resource_id, id))::int AS distinct_resources
        FROM security_findings
        ${where}
        GROUP BY category
      `,
      params,
    ),
    db.query(
      `
        SELECT AVG(percentage)::float8 AS percentage
        FROM security_scores
        ${where}
      `,
      params,
    ),
    db.query(
      `
        SELECT
          f.subscription_id,
          COUNT(*)::int AS finding_count,
          COUNT(*) FILTER (WHERE f.severity IN ('Critical', 'High'))::int AS high_or_critical_count,
          COUNT(*) FILTER (WHERE f.category = 'Alert')::int AS active_alerts,
          s.secure_score_percent
        FROM security_findings f
        LEFT JOIN (
          SELECT subscription_id, MAX(percentage)::float8 AS secure_score_percent
          FROM security_scores
          GROUP BY subscription_id
        ) s
          ON s.subscription_id = f.subscription_id
        ${where ? "WHERE f.subscription_id = $1" : ""}
        GROUP BY f.subscription_id, s.secure_score_percent
        ORDER BY high_or_critical_count DESC, finding_count DESC, f.subscription_id ASC
      `,
      params,
    ),
  ]);

  const severityCounts = Object.fromEntries(
    severityResult.rows.map((row) => [String(row.severity), Number(row.count)]),
  ) as Record<string, number>;
  const categoryCounts = Object.fromEntries(
    categoryResult.rows.map((row) => [
      String(row.category),
      {
        count: Number(row.count),
        distinctResources: Number(row.distinct_resources),
      },
    ]),
  ) as Record<string, { count: number; distinctResources: number }>;

  return {
    totalFindings: Object.values(severityCounts).reduce((sum, count) => sum + count, 0),
    criticalCount: severityCounts.Critical ?? 0,
    highCount: severityCounts.High ?? 0,
    mediumCount: severityCounts.Medium ?? 0,
    lowCount: severityCounts.Low ?? 0,
    informationalCount: severityCounts.Informational ?? 0,
    activeAlerts: categoryCounts.Alert?.count ?? 0,
    unhealthyAssessments: categoryCounts.Assessment?.count ?? 0,
    internetExposedResources: categoryCounts.NetworkExposure?.distinctResources ?? 0,
    publicAccessResources: categoryCounts.PublicAccess?.distinctResources ?? 0,
    legacyTlsResources: categoryCounts.LegacyTls?.distinctResources ?? 0,
    secureScorePercent:
      scoreResult.rows[0]?.percentage == null ? null : Number(scoreResult.rows[0]?.percentage),
    subscriptions: subscriptionResult.rows.map((row) => ({
      subscriptionId: String(row.subscription_id),
      findingCount: Number(row.finding_count),
      highOrCriticalCount: Number(row.high_or_critical_count),
      activeAlerts: Number(row.active_alerts),
      secureScorePercent:
        row.secure_score_percent == null ? null : Number(row.secure_score_percent),
    })),
  };
}
