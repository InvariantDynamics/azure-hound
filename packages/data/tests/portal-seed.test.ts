import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  PORTAL_REGISTRY_SEED_ENTRIES,
  seedPortalRegistryEntries,
} from "../src/seed.js";

type MockResult = {
  rows?: unknown[];
  rowCount?: number | null;
};

function createExecutor(results: MockResult[] = []) {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => {
    const next = results.shift() ?? {};
    return {
      rows: next.rows ?? [],
      rowCount: next.rowCount ?? null,
    };
  });

  return {
    executor: { query } as unknown as PoolClient,
    query,
  };
}

describe("portal seed", () => {
  it("contains the required provider-neutral portal entries", () => {
    expect(PORTAL_REGISTRY_SEED_ENTRIES).toHaveLength(5);
    expect(PORTAL_REGISTRY_SEED_ENTRIES.map((entry) => entry.urlTemplate)).toEqual([
      "https://portal.azure.com",
      "https://defender.microsoft.com",
      "https://pim.microsoft.com",
      "https://dash.cloudflare.com",
      "https://one.dash.cloudflare.com",
    ]);
    expect(PORTAL_REGISTRY_SEED_ENTRIES.map((entry) => entry.key)).toEqual([
      "azure.portal.security",
      "azure.defender.portal",
      "azure.pim.portal",
      "cloudflare.dashboard",
      "cloudflare.one.dashboard",
    ]);
  });

  it("upserts all required portals and is safe to rerun", async () => {
    const { executor, query } = createExecutor([
      { rowCount: 1 },
      { rowCount: 1 },
      { rowCount: 1 },
      { rowCount: 1 },
      { rowCount: 1 },
      { rowCount: 1 },
      { rowCount: 1 },
      { rowCount: 1 },
      { rowCount: 1 },
      { rowCount: 1 },
    ]);

    await seedPortalRegistryEntries(executor);
    await seedPortalRegistryEntries(executor);

    expect(query).toHaveBeenCalledTimes(10);
    expect(String(query.mock.calls[0]?.[0])).toContain("ON CONFLICT (key) DO UPDATE SET");
    expect(query.mock.calls[0]?.[1]).toEqual([
      "portal-seed-azure-portal",
      "azure.portal.security",
      "Azure Portal",
      "azure",
      "portal",
      "https://portal.azure.com",
      null,
      "[]",
      "[]",
      '["azure","portal"]',
    ]);
    expect(query.mock.calls[4]?.[1]).toEqual([
      "portal-seed-cloudflare-one-dashboard",
      "cloudflare.one.dashboard",
      "Cloudflare One Dashboard",
      "cloudflare",
      "security",
      "https://one.dash.cloudflare.com",
      null,
      "[]",
      "[]",
      '["cloudflare","one"]',
    ]);
  });
});
