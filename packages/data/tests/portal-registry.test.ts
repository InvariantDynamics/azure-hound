import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  createPortalEntry,
  deletePortalEntry,
  getPortalEntryById,
  getPortalEntryByKey,
  listPortalEntries,
  updatePortalEntry,
} from "../src/repositories/portal-registry.js";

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

describe("PortalRegistryRepository", () => {
  it("creates, reads, lists, updates, and deletes portal entries", async () => {
    const { executor, query } = createExecutor([
      { rowCount: 1 },
      { rows: [{ id: "portal-1", key: "azure.portal.security" }] },
      { rows: [{ id: "portal-1", provider: "azure", category: "security" }] },
      { rows: [{ id: "portal-1", key: "azure.portal.security" }] },
      { rowCount: 1 },
      { rowCount: 1 },
    ]);

    const id = await createPortalEntry(executor, {
      id: "portal-1",
      key: "AZURE.PORTAL.SECURITY",
      title: "Azure Security Center",
      provider: "AZURE",
      category: "Security",
      urlTemplate: "https://portal.azure.com/#view/Microsoft_Azure_Security/SecurityMenuBlade/~/0",
      persona: "Security Analyst",
      requiredRoles: ["Reader"],
      requiredPimRoles: ["Security Admin"],
      tags: ["defender", "investigation"],
    });

    const byId = await getPortalEntryById(executor, "portal-1");
    const listed = await listPortalEntries(executor, {
      provider: "AZURE",
      category: "SECURITY",
      key: "AZURE.PORTAL.SECURITY",
      search: "security",
      limit: 5,
    });
    const byKey = await getPortalEntryByKey(executor, "AZURE.PORTAL.SECURITY");
    const updated = await updatePortalEntry(executor, "portal-1", {
      title: "Azure Defender Portal",
      tags: ["defender"],
    });
    const deleted = await deletePortalEntry(executor, "portal-1");

    expect(id).toBe("portal-1");
    expect(byId).toEqual({ id: "portal-1", key: "azure.portal.security" });
    expect(listed).toEqual([{ id: "portal-1", provider: "azure", category: "security" }]);
    expect(byKey).toEqual({ id: "portal-1", key: "azure.portal.security" });
    expect(updated).toBe(true);
    expect(deleted).toBe(true);

    expect(query).toHaveBeenCalledTimes(6);
    expect(query.mock.calls[0]?.[1]?.[1]).toBe("azure.portal.security");
    expect(query.mock.calls[0]?.[1]?.[3]).toBe("azure");
    expect(query.mock.calls[0]?.[1]?.[4]).toBe("security");
    expect(String(query.mock.calls[2]?.[0])).toContain("FROM portal_entries");
    expect(String(query.mock.calls[4]?.[0])).toContain("UPDATE portal_entries");
    expect(String(query.mock.calls[5]?.[0])).toContain("DELETE FROM portal_entries");
  });

  it("returns false when update patch is empty", async () => {
    const { executor, query } = createExecutor();
    const updated = await updatePortalEntry(executor, "portal-1", {});

    expect(updated).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });
});
