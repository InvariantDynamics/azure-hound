import type { Pool, PoolClient } from "pg";
import type { CostFactDaily } from "@threat-hound/contracts";

function getExecutor(executor: Pool | PoolClient): Pool | PoolClient {
  return executor;
}

export async function upsertCostFact(executor: Pool | PoolClient, fact: CostFactDaily): Promise<void> {
  const db = getExecutor(executor);
  await db.query(
    `
      INSERT INTO cost_facts_daily (
        date,
        subscription_id,
        resource_id,
        resource_type,
        resource_group,
        service_name,
        meter_category,
        meter_name,
        currency,
        actual_cost,
        amortized_cost,
        location,
        tags
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb
      )
      ON CONFLICT (date, subscription_id, COALESCE(resource_id, ''), service_name, meter_category, meter_name, currency)
      DO UPDATE SET
        resource_type = EXCLUDED.resource_type,
        resource_group = EXCLUDED.resource_group,
        actual_cost = EXCLUDED.actual_cost,
        amortized_cost = EXCLUDED.amortized_cost,
        location = EXCLUDED.location,
        tags = EXCLUDED.tags
    `,
    [
      fact.date,
      fact.subscriptionId,
      fact.resourceId,
      fact.resourceType,
      fact.resourceGroup,
      fact.serviceName,
      fact.meterCategory,
      fact.meterName,
      fact.currency,
      fact.actualCost,
      fact.amortizedCost,
      fact.location,
      JSON.stringify(fact.tags),
    ],
  );
}

export async function replaceDailyRollup(
  executor: Pool | PoolClient,
  date: string,
  groupBy: string,
  rows: Array<{ groupValue: string; currency: string; actualCost: number; amortizedCost: number }>,
): Promise<void> {
  const db = getExecutor(executor);
  await db.query(`DELETE FROM cost_rollups_daily WHERE date = $1 AND group_by = $2`, [date, groupBy]);

  for (const row of rows) {
    await db.query(
      `
      INSERT INTO cost_rollups_daily (
        date,
        group_by,
        group_value,
        currency,
        actual_cost,
        amortized_cost
      ) VALUES ($1,$2,$3,$4,$5,$6)
    `,
      [date, groupBy, row.groupValue, row.currency, row.actualCost, row.amortizedCost],
    );
  }
}

export async function getCostRollup(
  executor: Pool | PoolClient,
  startDate: string,
  endDate: string,
  groupBy: string,
) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT date, group_value, currency, SUM(actual_cost) AS actual_cost, SUM(amortized_cost) AS amortized_cost
      FROM cost_rollups_daily
      WHERE date >= $1 AND date <= $2 AND group_by = $3
      GROUP BY date, group_value, currency
      ORDER BY date ASC
    `,
    [startDate, endDate, groupBy],
  );

  return result.rows;
}

export async function getResourceCostSeries(
  executor: Pool | PoolClient,
  resourceId: string,
  startDate: string,
  endDate: string,
) {
  const db = getExecutor(executor);
  const result = await db.query(
    `
      SELECT date, currency, SUM(actual_cost) AS actual_cost, SUM(amortized_cost) AS amortized_cost
      FROM cost_facts_daily
      WHERE resource_id = $1 AND date >= $2 AND date <= $3
      GROUP BY date, currency
      ORDER BY date ASC
    `,
    [resourceId.toLowerCase(), startDate, endDate],
  );

  return result.rows;
}
