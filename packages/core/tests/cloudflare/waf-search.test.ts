import { describe, expect, it, vi } from "vitest";
import { searchCloudflareWafEvents } from "../../src/providers/cloudflare/events/waf-search.js";
import { createCloudflareClient } from "../../src/providers/cloudflare/client.js";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("CloudflareWafSearch", () => {
  it("applies zone filter through zone scoped endpoint", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        success: true,
        errors: [],
        messages: [],
        result: [{ zone_id: "zone-1", action: "block", occurred_at: "2026-05-09T01:00:00.000Z" }],
        result_info: { page: 1, per_page: 50, total_pages: 1, count: 1, total_count: 1 },
      }),
    ) as unknown as typeof fetch;

    const client = createCloudflareClient({ auth: { apiToken: "token" }, fetchImpl });
    const events = await searchCloudflareWafEvents(client, { zoneId: "zone-1" });

    expect(events).toHaveLength(1);
    expect(events[0]?.resourceExternalId).toBe("zone-1");
    expect((fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toContain("/zones/zone-1/security/events");
  });

  it("applies ip filter in query params", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        success: true,
        errors: [],
        messages: [],
        result: [{ zone_id: "zone-2", ip: "203.0.113.55", action: "allow", occurred_at: "2026-05-09T02:00:00.000Z" }],
        result_info: { page: 1, per_page: 50, total_pages: 1, count: 1, total_count: 1 },
      }),
    ) as unknown as typeof fetch;

    const client = createCloudflareClient({ auth: { apiToken: "token" }, fetchImpl });
    const events = await searchCloudflareWafEvents(client, { zoneId: "zone-2", ip: "203.0.113.55" });

    expect(events[0]?.ip).toBe("203.0.113.55");
    expect((fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toContain("ip=203.0.113.55");
  });

  it("applies rule ID filter in query params", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        success: true,
        errors: [],
        messages: [],
        result: [{ zone_id: "zone-3", rule_id: "rule-42", action: "block", occurred_at: "2026-05-09T03:00:00.000Z" }],
        result_info: { page: 1, per_page: 50, total_pages: 1, count: 1, total_count: 1 },
      }),
    ) as unknown as typeof fetch;

    const client = createCloudflareClient({ auth: { apiToken: "token" }, fetchImpl });
    const events = await searchCloudflareWafEvents(client, { zoneId: "zone-3", ruleId: "rule-42" });

    expect(events[0]?.subject).toMatchObject({ metadata: { ruleId: "rule-42" } });
    expect((fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toContain("rule_id=rule-42");
  });

  it("applies action filter in query params", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        success: true,
        errors: [],
        messages: [],
        result: [{ zone_id: "zone-4", action: "managed_challenge", occurred_at: "2026-05-09T04:00:00.000Z" }],
        result_info: { page: 1, per_page: 50, total_pages: 1, count: 1, total_count: 1 },
      }),
    ) as unknown as typeof fetch;

    const client = createCloudflareClient({ auth: { apiToken: "token" }, fetchImpl });
    const events = await searchCloudflareWafEvents(client, { zoneId: "zone-4", action: "managed_challenge" });

    expect(events[0]?.severity).toBe("Medium");
    expect((fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toContain("action=managed_challenge");
  });

  it("applies time range filters in query params", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        success: true,
        errors: [],
        messages: [],
        result: [{ zone_id: "zone-5", action: "allow", occurred_at: "2026-05-09T05:00:00.000Z" }],
        result_info: { page: 1, per_page: 50, total_pages: 1, count: 1, total_count: 1 },
      }),
    ) as unknown as typeof fetch;

    const client = createCloudflareClient({ auth: { apiToken: "token" }, fetchImpl });
    await searchCloudflareWafEvents(client, {
      zoneId: "zone-5",
      occurredAfter: "2026-05-09T00:00:00.000Z",
      occurredBefore: "2026-05-09T23:59:59.000Z",
    });

    const url = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string;
    expect(url).toContain("occurred_after=2026-05-09T00%3A00%3A00.000Z");
    expect(url).toContain("occurred_before=2026-05-09T23%3A59%3A59.000Z");
  });

  it("supports mixed filters and normalizes output", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        success: true,
        errors: [],
        messages: [],
        result: [
          {
            zone_id: "zone-mixed",
            action: "block",
            rule_id: "rule-mixed",
            ray_id: "ray-123",
            ip: "203.0.113.77",
            host: "app.example.com",
            path: "/admin",
            occurred_at: "2026-05-09T09:00:00.000Z",
          },
        ],
        result_info: { page: 1, per_page: 50, total_pages: 1, count: 1, total_count: 1 },
      }),
    ) as unknown as typeof fetch;

    const client = createCloudflareClient({ auth: { apiToken: "token" }, fetchImpl });
    const events = await searchCloudflareWafEvents(client, {
      zoneId: "zone-mixed",
      ip: "203.0.113.77",
      ruleId: "rule-mixed",
      action: "block",
      occurredAfter: "2026-05-09T00:00:00.000Z",
      occurredBefore: "2026-05-09T23:59:59.000Z",
    });

    expect(events).toEqual([
      expect.objectContaining({
        provider: "cloudflare",
        source: "cloudflare-waf-search",
        eventType: "firewall",
        resourceExternalId: "zone-mixed",
        severity: "High",
        ip: "203.0.113.77",
        domain: "app.example.com",
        url: "https://app.example.com/admin",
      }),
    ]);
  });

  it("returns empty results when API returns no events", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        success: true,
        errors: [],
        messages: [],
        result: [],
        result_info: { page: 1, per_page: 50, total_pages: 1, count: 0, total_count: 0 },
      }),
    ) as unknown as typeof fetch;

    const client = createCloudflareClient({ auth: { apiToken: "token" }, fetchImpl });
    const events = await searchCloudflareWafEvents(client, { zoneId: "zone-empty" });
    expect(events).toEqual([]);
  });

  it("skips malformed payload segments deterministically", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(200, {
        success: true,
        errors: [],
        messages: [],
        result: [
          { bad: "missing-zone" },
          "invalid-row",
          { zone_id: "zone-good", action: "allow", occurred_at: "2026-05-09T10:00:00.000Z" },
        ],
        result_info: { page: 1, per_page: 50, total_pages: 1, count: 3, total_count: 3 },
      }),
    ) as unknown as typeof fetch;

    const client = createCloudflareClient({ auth: { apiToken: "token" }, fetchImpl });
    const events = await searchCloudflareWafEvents(client, { zoneId: "zone-good" });

    expect(events).toHaveLength(1);
    expect(events[0]?.resourceExternalId).toBe("zone-good");
  });
});
