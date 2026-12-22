import type { PoolClient } from "pg";
import { describe, expect, it, vi } from "vitest";
import {
  createProviderAccount,
  createProviderCredential,
  deleteProviderAccount,
  deleteProviderCredential,
  deleteProviderFinding,
  deleteProviderResource,
  getProviderCredentialById,
  listProviderAccounts,
  listProviderCredentials,
  listProviderFindings,
  listProviderResources,
  rotateProviderCredentialSecretRef,
  updateProviderAccount,
  updateProviderFindingStatus,
  upsertProviderFinding,
  upsertProviderResource,
} from "../src/repositories/providers.js";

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

describe("ProviderRepository", () => {
  describe("provider accounts", () => {
    it("creates, updates, lists, and deletes provider accounts", async () => {
      const { executor, query } = createExecutor([
        { rowCount: 1 },
        { rows: [{ id: "acc-1", provider: "azure" }] },
        { rowCount: 1 },
        { rowCount: 1 },
      ]);

      const accountId = await createProviderAccount(executor, {
        id: "acc-1",
        provider: "Azure",
        accountId: "sub-123",
        tenantId: "tenant-1",
        displayName: "Primary",
        metadata: { env: "prod" },
      });

      const listed = await listProviderAccounts(executor, {
        provider: "AZURE",
        tenantId: "tenant-1",
        limit: 5,
      });

      const updated = await updateProviderAccount(executor, "acc-1", {
        displayName: "Renamed",
        metadata: { env: "staging" },
      });

      const deleted = await deleteProviderAccount(executor, "acc-1");

      expect(accountId).toBe("acc-1");
      expect(listed).toEqual([{ id: "acc-1", provider: "azure" }]);
      expect(updated).toBe(true);
      expect(deleted).toBe(true);

      expect(query).toHaveBeenCalledTimes(4);
      expect(query.mock.calls[0]?.[1]?.[1]).toBe("azure");
      expect(String(query.mock.calls[1]?.[0])).toContain("FROM provider_accounts");
      expect(String(query.mock.calls[2]?.[0])).toContain("UPDATE provider_accounts");
      expect(String(query.mock.calls[3]?.[0])).toContain("DELETE FROM provider_accounts");
    });

    it("returns false when account update patch is empty", async () => {
      const { executor, query } = createExecutor();
      const updated = await updateProviderAccount(executor, "acc-1", {});

      expect(updated).toBe(false);
      expect(query).not.toHaveBeenCalled();
    });
  });

  describe("provider resources", () => {
    it("upserts, lists, and soft-deletes provider resources", async () => {
      const { executor, query } = createExecutor([
        { rowCount: 1 },
        { rows: [{ id: "res-1", provider: "cloudflare" }] },
        { rowCount: 1 },
      ]);

      await upsertProviderResource(executor, {
        id: "res-1",
        provider: "CloudFlare",
        externalId: "ext-1",
        accountId: "acc-1",
        type: "dns_record",
        name: "A example.com",
        tags: { team: "secops" },
        raw: { proxied: true },
        firstSeenAt: "2026-05-08T00:00:00.000Z",
        lastSeenAt: "2026-05-08T00:00:00.000Z",
      });

      const rows = await listProviderResources(executor, {
        provider: "CLOUDFLARE",
        accountId: "acc-1",
        isDeleted: false,
      });

      const deleted = await deleteProviderResource(executor, "res-1");

      expect(rows).toEqual([{ id: "res-1", provider: "cloudflare" }]);
      expect(deleted).toBe(true);
      expect(query).toHaveBeenCalledTimes(3);
      expect(query.mock.calls[0]?.[1]?.[1]).toBe("cloudflare");
      expect(String(query.mock.calls[1]?.[0])).toContain("FROM provider_resources");
      expect(String(query.mock.calls[2]?.[0])).toContain("SET is_deleted = TRUE");
    });
  });

  describe("provider findings", () => {
    it("upserts, lists, updates status, and deletes provider findings", async () => {
      const { executor, query } = createExecutor([
        { rowCount: 1 },
        { rows: [{ id: "finding-1", severity: "High" }] },
        { rowCount: 1 },
        { rowCount: 1 },
      ]);

      await upsertProviderFinding(executor, {
        id: "finding-1",
        provider: "Azure",
        accountId: "acc-1",
        resourceExternalId: "ext-1",
        findingKey: "public-access",
        title: "Public access enabled",
        severity: "High",
        status: "Open",
        evidenceIds: ["ev-1"],
        remediationIds: ["rm-1"],
        firstSeenAt: "2026-05-08T00:00:00.000Z",
        observedAt: "2026-05-08T00:00:00.000Z",
      });

      const rows = await listProviderFindings(executor, {
        provider: "AZURE",
        severity: "High",
      });

      const statusUpdated = await updateProviderFindingStatus(executor, "finding-1", "Resolved");
      const deleted = await deleteProviderFinding(executor, "finding-1");

      expect(rows).toEqual([{ id: "finding-1", severity: "High" }]);
      expect(statusUpdated).toBe(true);
      expect(deleted).toBe(true);
      expect(query).toHaveBeenCalledTimes(4);
      expect(query.mock.calls[0]?.[1]?.[1]).toBe("azure");
      expect(String(query.mock.calls[1]?.[0])).toContain("FROM provider_findings");
      expect(String(query.mock.calls[2]?.[0])).toContain("SET status = $2");
      expect(String(query.mock.calls[3]?.[0])).toContain("DELETE FROM provider_findings");
    });
  });

  describe("provider credentials", () => {
    it("stores secret_ref and supports read/rotate/delete", async () => {
      const { executor, query } = createExecutor([
        { rowCount: 1 },
        { rows: [{ id: "cred-1", secret_ref: "vault://provider/cred-1" }] },
        { rows: [{ id: "cred-1", secret_ref: "vault://provider/cred-1" }] },
        { rowCount: 1 },
        { rowCount: 1 },
      ]);

      const credentialId = await createProviderCredential(executor, {
        id: "cred-1",
        provider: "Azure",
        profileType: "service-principal",
        displayName: "default",
        tenantId: "tenant-1",
        accountId: "sub-123",
        scopes: ["https://management.azure.com/.default"],
        secretRef: "vault://provider/cred-1",
        createdBy: "test",
      });

      const listed = await listProviderCredentials(executor, { provider: "AZURE", profileType: "service-principal" });
      const fetched = await getProviderCredentialById(executor, "cred-1");
      const rotated = await rotateProviderCredentialSecretRef(executor, "cred-1", "vault://provider/cred-2");
      const deleted = await deleteProviderCredential(executor, "cred-1");

      expect(credentialId).toBe("cred-1");
      expect(listed).toEqual([{ id: "cred-1", secret_ref: "vault://provider/cred-1" }]);
      expect(fetched).toEqual({ id: "cred-1", secret_ref: "vault://provider/cred-1" });
      expect(rotated).toBe(true);
      expect(deleted).toBe(true);

      const insertParams = query.mock.calls[0]?.[1] as unknown[];
      expect(insertParams[7]).toBe("vault://provider/cred-1");
      expect(String(query.mock.calls[0]?.[0])).toContain("secret_ref");
      expect(query).toHaveBeenCalledTimes(5);
    });

    it("rejects plaintext secret fields", async () => {
      const { executor, query } = createExecutor();

      await expect(
        createProviderCredential(executor, {
          provider: "azure",
          profileType: "service-principal",
          secretRef: "vault://provider/cred-1",
          secret: "plaintext-not-allowed",
        }),
      ).rejects.toThrow("plaintext credential field 'secret' is not allowed");

      expect(query).not.toHaveBeenCalled();
    });
  });
});
