import { parse } from "csv-parse/sync";
import type { CostFactDaily } from "@threat-hound/contracts";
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
      meterName: value(row, "MeterName", "meterName", "Meter", "meter") ?? value(row, "MeterCategory", "meterCategory") ?? "Unknown",
      currency: value(row, "BillingCurrency", "currency", "Currency") ?? "USD",
      actualCost: toNumber(value(row, "CostInBillingCurrency", "ActualCost", "costInBillingCurrency")),
      amortizedCost: toNumber(value(row, "AmortizedCost", "amortizedCost")),
      location: value(row, "ResourceLocation", "location") ?? null,
      tags: parseCostTags(value(row, "Tags", "tags", "TagValues")),
    };
  });
}

export type CostQueryMetric = "ActualCost" | "AmortizedCost";

type CostQueryResponse = {
  columns: Array<{ name: string }>;
  rows: unknown[][];
};

export function parseCostQueryResponse(
  response: CostQueryResponse,
  subscriptionId: string,
  metric: CostQueryMetric,
): CostFactDaily[] {
  const columnIndexes = new Map<string, number>();
  for (const [index, column] of response.columns.entries()) {
    columnIndexes.set(column.name, index);
  }

  return response.rows.map((row) => {
    const preTaxCost = toRowNumber(readCell(row, columnIndexes, "PreTaxCost"));
    const usageDate = normalizeUsageDate(readCell(row, columnIndexes, "UsageDate"));
    const rawResourceId = readCell(row, columnIndexes, "ResourceId");
    const meterCategory = readCell(row, columnIndexes, "MeterCategory") ?? "Unknown";
    const meterName = readCell(row, columnIndexes, "Meter", "MeterName") ?? meterCategory;

    return {
      date: usageDate,
      subscriptionId: subscriptionId.toLowerCase(),
      resourceId: rawResourceId ? normalizeArmId(rawResourceId) : null,
      resourceType: readCell(row, columnIndexes, "ResourceType"),
      resourceGroup: readCell(row, columnIndexes, "ResourceGroup")?.toLowerCase() ?? null,
      serviceName: readCell(row, columnIndexes, "ServiceName") ?? "Unknown",
      meterCategory,
      meterName,
      currency: readCell(row, columnIndexes, "Currency") ?? "USD",
      actualCost: metric === "ActualCost" ? preTaxCost : 0,
      amortizedCost: metric === "AmortizedCost" ? preTaxCost : 0,
      location: readCell(row, columnIndexes, "ResourceLocation")?.toLowerCase() ?? null,
      tags: {},
    };
  });
}

export function mergeCostFacts(facts: CostFactDaily[]): CostFactDaily[] {
  const merged = new Map<string, CostFactDaily>();

  for (const fact of facts) {
    const key = [
      fact.date,
      fact.subscriptionId,
      fact.resourceId ?? "",
      fact.resourceType ?? "",
      fact.resourceGroup ?? "",
      fact.serviceName,
      fact.meterCategory,
      fact.meterName,
      fact.currency,
      fact.location ?? "",
    ].join("|");

    const current = merged.get(key);
    if (current) {
      current.actualCost += fact.actualCost;
      current.amortizedCost += fact.amortizedCost;
      current.tags = { ...current.tags, ...fact.tags };
      continue;
    }

    merged.set(key, { ...fact, tags: { ...fact.tags } });
  }

  return [...merged.values()];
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

function readCell(
  row: unknown[],
  columnIndexes: Map<string, number>,
  ...columnNames: string[]
): string | null {
  for (const columnName of columnNames) {
    const index = columnIndexes.get(columnName);
    if (index == null) {
      continue;
    }

    const value = row[index];
    if (value == null || value === "") {
      continue;
    }

    return String(value);
  }

  return null;
}

function normalizeUsageDate(value: string | null): string {
  if (!value) {
    throw new Error("Cost query row is missing UsageDate");
  }

  if (/^\d{8}$/.test(value)) {
    return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`;
  }

  return value.slice(0, 10);
}

function toRowNumber(value: string | null): number {
  if (!value) {
    return 0;
  }

  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}
