import { describe, expect, it, vi } from "vitest";
import { createCloudflareClient } from "../../src/providers/cloudflare/client.js";
import {
  collectCloudflareDnsRecords,
  normalizeCloudflareDnsRecord,
} from "../../src/providers/cloudflare/collectors/dns-records.js";
import { CloudflareAuthError, CloudflareError } from "../../src/providers/cloudflare/errors.js";

describe("CloudflareDnsRecordCollector", () => {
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

  describe("normalizeCloudflareDnsRecord", () => {
    it("maps API DNS record to ProviderResource with correct fields", () => {
      const record = {
        id: "rec-123",
        zone_id: "zone-456",
        zone_name: "example.com",
        name: "www.example.com",
        type: "A",
        content: "192.0.2.1",
        ttl: 300,
        proxied: true,
        priority: 10,
        created_on: "2026-05-08T12:00:00.000Z",
        modified_on: "2026-05-08T12:00:00.000Z",
      };

      const normalized = normalizeCloudflareDnsRecord(record);

      expect(normalized.provider).toBe("cloudflare");
      expect(normalized.externalId).toBe("rec-123");
      expect(normalized.zoneId).toBe("zone-456");
      expect(normalized.type).toBe("cloudflare/dns-record");
      expect(normalized.name).toBe("www.example.com");
      expect(normalized.tenantId).toBeNull();
      expect(normalized.accountId).toBeNull();
      expect(normalized.subscriptionId).toBeNull();
      expect(normalized.resourceGroup).toBeNull();
      expect(normalized.region).toBeNull();
      expect(normalized.tags).toEqual({
        recordType: "A",
        content: "192.0.2.1",
        ttl: "300",
        proxied: "true",
        priority: "10",
      });
      expect(normalized.raw).toEqual(record);
    });

    it("handles minimal record with only required fields", () => {
      const record = {
        id: "rec-min",
        zone_id: "zone-min",
        zone_name: "minimal.com",
        name: "minimal.com",
        type: "TXT",
        content: "v=spf1 include:_spf.example.com ~all",
        ttl: 3600,
        proxied: false,
      };

      const normalized = normalizeCloudflareDnsRecord(record);

      expect(normalized.externalId).toBe("rec-min");
      expect(normalized.zoneId).toBe("zone-min");
      expect(normalized.name).toBe("minimal.com");
      expect(normalized.type).toBe("cloudflare/dns-record");
      expect(normalized.tags).toEqual({
        recordType: "TXT",
        content: "v=spf1 include:_spf.example.com ~all",
        ttl: "3600",
        proxied: "false",
      });
      expect(normalized.raw).toEqual(record);
    });

    it("handles record without optional priority", () => {
      const record = {
        id: "rec-noprio",
        zone_id: "zone-789",
        zone_name: "example.com",
        name: "example.com",
        type: "CNAME",
        content: "target.example.com",
        ttl: 300,
        proxied: false,
      };

      const normalized = normalizeCloudflareDnsRecord(record);

      expect(normalized.tags).not.toHaveProperty("priority");
      expect(normalized.tags).toEqual({
        recordType: "CNAME",
        content: "target.example.com",
        ttl: "300",
        proxied: "false",
      });
    });
  });

  describe("collectCloudflareDnsRecords", () => {
    it("collects and normalizes DNS records from a single page", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [
              {
                id: "rec-1",
                zone_id: "zone-1",
                zone_name: "one.com",
                name: "www.one.com",
                type: "A",
                content: "192.0.2.1",
                ttl: 300,
                proxied: true,
              },
              {
                id: "rec-2",
                zone_id: "zone-1",
                zone_name: "one.com",
                name: "mail.one.com",
                type: "MX",
                content: "mail.one.com",
                ttl: 300,
                proxied: false,
                priority: 10,
              },
            ],
            result_info: { page: 1, per_page: 50, total_pages: 1, count: 2, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "test-token" },
        fetchImpl,
      });

      const resources = await collectCloudflareDnsRecords(client, "zone-1");

      expect(resources).toHaveLength(2);
      expect(resources[0].externalId).toBe("rec-1");
      expect(resources[0].name).toBe("www.one.com");
      expect(resources[0].type).toBe("cloudflare/dns-record");
      expect(resources[0].zoneId).toBe("zone-1");
      expect(resources[0].tags.recordType).toBe("A");
      expect(resources[1].externalId).toBe("rec-2");
      expect(resources[1].name).toBe("mail.one.com");
      expect(resources[1].tags.recordType).toBe("MX");
      expect(resources[1].tags.priority).toBe("10");

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(1);
      expect(calls[0][0]).toContain("/zones/zone-1/dns_records");
    });

    it("collects DNS records across multiple pages in deterministic order", async () => {
      const fetchImpl = mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: [
              {
                id: "rec-a",
                zone_id: "zone-x",
                zone_name: "page.com",
                name: "a.page.com",
                type: "A",
                content: "192.0.2.1",
                ttl: 300,
                proxied: true,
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
                id: "rec-b",
                zone_id: "zone-x",
                zone_name: "page.com",
                name: "b.page.com",
                type: "CNAME",
                content: "target.page.com",
                ttl: 300,
                proxied: false,
              },
            ],
            result_info: { page: 2, per_page: 1, total_pages: 2, count: 1, total_count: 2 },
          }),
      ]);

      const client = createCloudflareClient({
        auth: { apiToken: "test-token" },
        fetchImpl,
      });

      const resources = await collectCloudflareDnsRecords(client, "zone-x");

      expect(resources).toHaveLength(2);
      expect(resources.map((r) => r.externalId)).toEqual(["rec-a", "rec-b"]);

      const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
      expect(calls).toHaveLength(2);
      expect(calls[0][0]).toContain("page=1");
      expect(calls[1][0]).toContain("page=2");
      expect(calls[0][0]).toContain("/zones/zone-x/dns_records");
      expect(calls[1][0]).toContain("/zones/zone-x/dns_records");
    });

    it("returns empty array when no DNS records exist", async () => {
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

      const resources = await collectCloudflareDnsRecords(client, "zone-empty");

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

      await expect(collectCloudflareDnsRecords(client, "zone-1")).rejects.toBeInstanceOf(CloudflareAuthError);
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

      const error = await collectCloudflareDnsRecords(client, "zone-1").catch((e: unknown) => e);
      expect(error).toBeInstanceOf(CloudflareError);
      expect((error as CloudflareError).statusCode).toBe(500);
    });
  });
});
