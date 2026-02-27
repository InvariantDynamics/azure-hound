import { parse } from "csv-parse/sync";
import type { CostFactDaily } from "@azure-inventory/contracts";
import { normalizeArmId } from "./arm.js";
import { parseCostTags } from "./tags.js";

type CsvRecord = Record<string, string | undefined>;

function value(record: CsvRecord, ...keys: string[]): string | undefined {
  for (const key of keys) {
    if (record[key] != null && record[key] !== "") {
      return record[key];
    }
  }
  return undefined;
}

function toNumber(input: string | undefined): number {
  if (!input) {
    return 0;
  }

  const n = Number(input);
  return Number.isFinite(n) ? n : 0;
}

export function parseCostExportCsv(input: string): CostFactDaily[] {
  const rows = parse(input, {
    columns: true,
    skip_empty_lines: true,
    relax_quotes: true,
    trim: true,
  }) as CsvRecord[];

  return rows.map((row) => {
    const rawResourceId = value(row, "ResourceId", "resourceId");
    const date = value(row, "Date", "date", "UsageDate", "usageDate");

    if (!date) {
      throw new Error("Cost export row is missing Date column");
    }

    return {
      date,
      subscriptionId: (value(row, "SubscriptionId", "subscriptionId") ?? "").toLowerCase(),
      resourceId: rawResourceId ? normalizeArmId(rawResourceId) : null,
      resourceType: value(row, "ResourceType", "resourceType") ?? null,
      resourceGroup: value(row, "ResourceGroup", "resourceGroup")?.toLowerCase() ?? null,
      serviceName: value(row, "ServiceName", "serviceName", "ConsumedService") ?? "Unknown",
      meterCategory: value(row, "MeterCategory", "meterCategory") ?? "Unknown",
      currency: value(row, "BillingCurrency", "currency", "Currency") ?? "USD",
      actualCost: toNumber(value(row, "CostInBillingCurrency", "ActualCost", "costInBillingCurrency")),
      amortizedCost: toNumber(value(row, "AmortizedCost", "amortizedCost")),
      location: value(row, "ResourceLocation", "location") ?? null,
      tags: parseCostTags(value(row, "Tags", "tags", "TagValues")),
    };
  });
}

export function rollupCosts(
  facts: CostFactDaily[],
  groupBy: "subscription" | "resourceGroup" | "service" | "region",
): Map<string, { actual: number; amortized: number }> {
  const results = new Map<string, { actual: number; amortized: number }>();

  for (const fact of facts) {
    const key =
      groupBy === "subscription"
        ? fact.subscriptionId
        : groupBy === "resourceGroup"
          ? fact.resourceGroup ?? "unattributed"
          : groupBy === "service"
            ? fact.serviceName
            : fact.location ?? "global";

    const current = results.get(key) ?? { actual: 0, amortized: 0 };
    current.actual += fact.actualCost;
    current.amortized += fact.amortizedCost;
    results.set(key, current);
  }

  return results;
}
