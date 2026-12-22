import { describe, expect, it, vi } from "vitest";
import { createCloudflareClient } from "../../src/providers/cloudflare/client.js";
import {
  collectCloudflareZones,
  normalizeCloudflareZone,
} from "../../src/providers/cloudflare/collectors/zones.js";
import { CloudflareAuthError, CloudflareError } from "../../src/providers/cloudflare/errors.js";

describe("CloudflareZoneCollector", () => {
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

  describe("normalizeCloudflareZone", () => {
    it("maps API zone to ProviderResource with correct fields", () => {
      const zone = {
        id: "zone-123",
        name: "example.com",
        status: "active",
        paused: false,
        type: "full",
        account: { id: "acct-456", name: "Example Account" },
        name_servers: ["karl.ns.cloudflare.com", "lara.ns.cloudflare.com"],
        original_name_servers: ["ns1.oldhost.com"],
        created_on: "2026-05-08T12:00:00.000Z",
        modified_on: "2026-05-08T12:00:00.000Z",
      };

      const normalized = normalizeCloudflareZone(zone);

      expect(normalized.provider).toBe("cloudflare");
      expect(normalized.externalId).toBe("zone-123");
      expect(normalized.accountId).toBe("acct-456");
      expect(normalized.zoneId).toBe("zone-123");
      expect(normalized.type).toBe("cloudflare/zone");
      expect(normalized.name).toBe("example.com");
      expect(normalized.tenantId).toBeNull();
      expect(normalized.subscriptionId).toBeNull();
      expect(normalized.resourceGroup).toBeNull();
      expect(normalized.region).toBeNull();
      expect(normalized.tags).toEqual({
        status: "active",
        paused: "false",
        zoneType: "full",
      });
      expect(normalized.raw).toEqual(zone);
    });

    it("handles minimal zone with only required fields", () => {
      const zone = {
        id: "zone-min",
        name: "minimal.com",
      };

      const normalized = normalizeCloudflareZone(zone);

      expect(normalized.externalId).toBe("zone-min");
      expect(normalized.name).toBe("minimal.com");
      expect(normalized.accountId).toBeNull();
      expect(normalized.zoneId).toBe("zone-min");
      expect(normalized.tags).toEqual({});
      expect(normalized.raw).toEqual(zone);
    });

    it("handles zone without account", () => {
      const zone = {
        id: "zone-noacct",
        name: "noaccount.com",
        status: "pending",
        paused: true,
      };

      const normalized = normalizeCloudflareZone(zone);

      expect(normalized.accountId).toBeNull();
      expect(normalized.tags).toEqual({
        status: "pending",
        paused: "true",
      });
    });
  });

  describe("collectCloudflareZones", () => {
    it("collects and normalizes zones from a single page", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [
              {
                id: "zone-1",
                name: "one.com",
                status: "active",
                paused: false,
                type: "full",
                account: { id: "acct-1", name: "Account One" },
              },
              {
                id: "zone-2",
                name: "two.com",
                status: "active",
                paused: false,
                type: "partial",
                account: { id: "acct-1", name: "Account One" },
              },
            ],
            result_info: { page: 1, per_page: 50, total_pages: 1, count: 2, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "test-token" },
        fetchImpl,
      });

      const resources = await collectCloudflareZones(client);

      expect(resources).toHaveLength(2);
      expect(resources[0].externalId).toBe("zone-1");
      expect(resources[0].name).toBe("one.com");
      expect(resources[0].accountId).toBe("acct-1");
      expect(resources[0].type).toBe("cloudflare/zone");
      expect(resources[1].externalId).toBe("zone-2");
      expect(resources[1].name).toBe("two.com");
      expect(resources[1].accountId).toBe("acct-1");

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toContain("/zones");
    });

    it("collects zones across multiple pages in deterministic order", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [
              {
                id: "zone-a",
                name: "page-a.com",
                status: "active",
                account: { id: "acct-a", name: "Account A" },
              },
            ],
            result_info: { page: 1, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [
              {
                id: "zone-b",
                name: "page-b.com",
                status: "active",
                account: { id: "acct-b", name: "Account B" },
              },
            ],
            result_info: { page: 2, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "test-token" },
        fetchImpl,
      });

      const resources = await collectCloudflareZones(client);

      expect(resources).toHaveLength(2);
      expect(resources.map((r) => r.externalId)).toEqual(["zone-a", "zone-b"]);

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[0][0]).toContain("page=1");
      expect(calls[1][0]).toContain("page=2");
    });

    it("returns empty array when no zones exist", async () => {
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

      const resources = await collectCloudflareZones(client);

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

      await expect(collectCloudflareZones(client)).rejects.toBeInstanceOf(CloudflareAuthError);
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

      const error = await collectCloudflareZones(client).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(CloudflareError);
      expect((error as CloudflareError).statusCode).toBe(500);
    });
  });
});
