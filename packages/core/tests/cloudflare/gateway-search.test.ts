import { describe, expect, it, vi } from "vitest";

import { createCloudflareClient } from "../../src/providers/cloudflare/client.js";
import { searchCloudflareGatewayEvents } from "../../src/providers/cloudflare/events/gateway-search.js";

describe("CloudflareGatewaySearch", () => {
  function mockFetch(responses: Array<() => Response>): typeof fetch {
    let callIndex = 0;
    return vi.fn(async () => {
      const response = responses[callIndex]();
      callIndex = Math.min(callIndex + 1, responses.length - 1);
      return response;
    }) as unknown as typeof fetch;
  }

  function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  function makeClient(records: unknown[], fetchImpl?: typeof fetch) {
    const clientFetch =
      fetchImpl ??
      mockFetch([
        () =>
          jsonResponse(200, {
            success: true,
            errors: [],
            messages: [],
            result: records,
            result_info: { page: 1, per_page: 50, total_pages: 1, count: records.length, total_count: records.length },
          }),
      ]);

    return {
      fetchImpl: clientFetch,
      client: createCloudflareClient({
        auth: { apiToken: "gateway-test-token" },
        fetchImpl: clientFetch,
      }),
    };
  }

  function baseGatewayRecords(): unknown[] {
    return [
      {
        occurred_at: "2026-05-08T10:00:00.000Z",
        event_type: "dns",
        action: "allow",
        user_email: "alice@example.com",
        domain: "dns.example.com",
        ip: "203.0.113.10",
        zone_id: "zone-1",
        policy_id: "policy-dns",
        rule_id: "rule-dns",
        ray_id: "ray-1",
      },
      {
        occurred_at: "2026-05-08T11:00:00.000Z",
        event_type: "http",
        action: "block",
        user_email: "bob@example.com",
        domain: "http.example.com",
        ip: "203.0.113.11",
        zone_id: "zone-1",
        policy_id: "policy-http",
        rule_id: "rule-http",
        ray_id: "ray-2",
      },
      {
        occurred_at: "2026-05-08T12:00:00.000Z",
        event_type: "network",
        action: "isolate",
        user_email: "charlie@example.com",
        domain: "network.example.com",
        ip: "203.0.113.12",
        zone_id: "zone-2",
        policy_id: "policy-net",
        rule_id: "rule-net",
        ray_id: "ray-3",
      },
    ];
  }

  it("normalizes gateway records into provider-neutral SecurityEvidenceEvent", async () => {
    const { client } = makeClient(baseGatewayRecords());

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
    });

    expect(events).toHaveLength(3);
    expect(events.map((event) => event.eventType)).toEqual(["dns", "http", "network"]);
    expect(events[0]).toMatchObject({
      provider: "cloudflare",
      source: "cloudflare-gateway-search",
      ip: "203.0.113.10",
      domain: "dns.example.com",
      resourceExternalId: "zone-1",
      severity: "Low",
      correlationIds: ["ray-1", "policy-dns", "rule-dns"],
    });
    expect(events[1].severity).toBe("High");
    expect(events[2].severity).toBe("Informational");
  });

  it("filters by user email", async () => {
    const { client } = makeClient(baseGatewayRecords());

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
      filter: { kind: "gateway", userEmail: "bob@example.com" },
    });

    expect(events).toHaveLength(1);
    expect(events[0].domain).toBe("http.example.com");
  });

  it("filters by domain", async () => {
    const { client } = makeClient(baseGatewayRecords());

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
      filter: { kind: "gateway", domain: "network.example.com" },
    });

    expect(events).toHaveLength(1);
    expect(events[0].ip).toBe("203.0.113.12");
  });

  it("filters by IP address", async () => {
    const { client } = makeClient(baseGatewayRecords());

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
      filter: { kind: "gateway", ip: "203.0.113.11" },
    });

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe("http");
  });

  it("filters by action", async () => {
    const { client } = makeClient(baseGatewayRecords());

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
      filter: { kind: "gateway", action: "block" },
    });

    expect(events).toHaveLength(1);
    expect(events[0].domain).toBe("http.example.com");
  });

  it("filters by time range", async () => {
    const { client } = makeClient(baseGatewayRecords());

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
      filter: {
        kind: "gateway",
        occurredAfter: "2026-05-08T10:30:00.000Z",
        occurredBefore: "2026-05-08T11:30:00.000Z",
      },
    });

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe("http");
  });

  it("applies combined filters deterministically", async () => {
    const { client } = makeClient(baseGatewayRecords());

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
      filter: {
        kind: "gateway",
        userEmail: "alice@example.com",
        domain: "dns.example.com",
        ip: "203.0.113.10",
        action: "allow",
        occurredAfter: "2026-05-08T09:59:00.000Z",
        occurredBefore: "2026-05-08T10:01:00.000Z",
      },
    });

    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe("dns");
  });

  it("returns empty array when no events match filters", async () => {
    const { client } = makeClient(baseGatewayRecords());

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
      filter: { kind: "gateway", domain: "nope.example.com" },
    });

    expect(events).toEqual([]);
  });

  it("handles malformed upstream payload items safely by skipping them", async () => {
    const malformedPayload = [
      ...baseGatewayRecords(),
      "bad-record",
      42,
      null,
      ["array-record"],
    ];
    const { client } = makeClient(malformedPayload);

    const events = await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
    });

    expect(events).toHaveLength(3);
    expect(events.every((event) => event.provider === "cloudflare")).toBe(true);
  });

  it("sends gateway query params for supported filters", async () => {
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

    const { client } = makeClient([], fetchImpl);

    await searchCloudflareGatewayEvents({
      client,
      accountId: "acct-123",
      filter: {
        kind: "gateway",
        zoneId: "zone-xyz",
        userEmail: "operator@example.com",
        domain: "app.example.com",
        ip: "203.0.113.15",
        action: "allow",
        occurredAfter: "2026-05-08T00:00:00.000Z",
        occurredBefore: "2026-05-09T00:00:00.000Z",
      },
    });

    const calls = (fetchImpl as ReturnType<typeof vi.fn>).mock.calls;
    expect(calls).toHaveLength(1);
    const requestedUrl = String(calls[0][0]);

    expect(requestedUrl).toContain("/accounts/acct-123/gateway/events");
    expect(requestedUrl).toContain("zone_id=zone-xyz");
    expect(requestedUrl).toContain("user_email=operator%40example.com");
    expect(requestedUrl).toContain("domain=app.example.com");
    expect(requestedUrl).toContain("ip=203.0.113.15");
    expect(requestedUrl).toContain("action=allow");
    expect(requestedUrl).toContain("occurred_after=2026-05-08T00%3A00%3A00.000Z");
    expect(requestedUrl).toContain("occurred_before=2026-05-09T00%3A00%3A00.000Z");
  });
});
