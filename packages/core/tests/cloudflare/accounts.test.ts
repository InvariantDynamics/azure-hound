import { describe, expect, it, vi } from "vitest";
import { createCloudflareClient } from "../../src/providers/cloudflare/client.js";
import {
  collectCloudflareAccounts,
  normalizeCloudflareAccount,
} from "../../src/providers/cloudflare/collectors/accounts.js";
import { CloudflareAuthError, CloudflareError } from "../../src/providers/cloudflare/errors.js";

describe("CloudflareAccountCollector", () => {
  function mockFetch(responses: Array<() => Response>): typeof fetch {
    let callIndex = 0;
    return vi.fn(async () => {
      const response = responses[callIndex]();
      callIndex = Math.min(callIndex + 1, responses.length - 1);
      return response;
    }) as unknown as typeof fetch;
  }

  function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", ...headers },
    });
  }

  describe("normalizeCloudflareAccount", () => {
    it("maps API account to ProviderResource with correct fields", () => {
      const account = {
        id: "acct-123",
        name: "Example Account",
        status: "active",
        type: "enterprise",
        created_on: "2026-05-08T12:00:00.000Z",
      };

      const normalized = normalizeCloudflareAccount(account);

      expect(normalized.provider).toBe("cloudflare");
      expect(normalized.externalId).toBe("acct-123");
      expect(normalized.accountId).toBe("acct-123");
      expect(normalized.type).toBe("cloudflare/account");
      expect(normalized.name).toBe("Example Account");
      expect(normalized.tenantId).toBeNull();
      expect(normalized.subscriptionId).toBeNull();
      expect(normalized.zoneId).toBeNull();
      expect(normalized.resourceGroup).toBeNull();
      expect(normalized.region).toBeNull();
      expect(normalized.tags).toEqual({});
      expect(normalized.raw).toEqual(account);
    });

    it("handles minimal account with only required fields", () => {
      const account = {
        id: "acct-min",
        name: "Minimal",
      };

      const normalized = normalizeCloudflareAccount(account);

      expect(normalized.externalId).toBe("acct-min");
      expect(normalized.name).toBe("Minimal");
      expect(normalized.raw).toEqual(account);
    });
  });

  describe("collectCloudflareAccounts", () => {
    it("collects and normalizes accounts from a single page", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [
              {
                id: "acct-1",
                name: "Account One",
                status: "active",
                type: "standard",
              },
              {
                id: "acct-2",
                name: "Account Two",
                status: "active",
                type: "enterprise",
              },
            ],
            result_info: { page: 1, per_page: 50, total_pages: 1, count: 2, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "test-token" },
        fetchImpl,
      });

      const resources = await collectCloudflareAccounts(client);

      expect(resources).toHaveLength(2);
      expect(resources[0].externalId).toBe("acct-1");
      expect(resources[0].name).toBe("Account One");
      expect(resources[1].externalId).toBe("acct-2");
      expect(resources[1].name).toBe("Account Two");

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toContain("/accounts");
    });

    it("collects accounts across multiple pages in deterministic order", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [{ id: "acct-a", name: "Page A" }],
            result_info: { page: 1, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [{ id: "acct-b", name: "Page B" }],
            result_info: { page: 2, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "test-token" },
        fetchImpl,
      });

      const resources = await collectCloudflareAccounts(client);

      expect(resources).toHaveLength(2);
      expect(resources.map((r) => r.externalId)).toEqual(["acct-a", "acct-b"]);

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[0][0]).toContain("page=1");
      expect(calls[1][0]).toContain("page=2");
    });

    it("returns empty array when no accounts exist", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [],
            result_info: { page: 1, per_page: 50, total_pages: 1, count: 0, total_count: 0 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "test-token" },
        fetchImpl,
      });

      const resources = await collectCloudflareAccounts(client);

      expect(resources).toEqual([]);
    });

    it("propagates auth errors from the client", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(401, {
            success: false,
            errors: [{ code: 10000, message: "Invalid token" }],
            messages: [],
            result: null,
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "bad-token" },
        fetchImpl,
      });

      await expect(collectCloudflareAccounts(client)).rejects.toBeInstanceOf(CloudflareAuthError);
    });

    it("propagates generic API errors from the client", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(500, {
            success: false,
            errors: [{ code: 9999, message: "Internal error" }],
            messages: [],
            result: null,
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "test-token" },
        fetchImpl,
      });

      const error = await collectCloudflareAccounts(client).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(CloudflareError);
      expect((error as CloudflareError).statusCode).toBe(500);
    });
  });
});
