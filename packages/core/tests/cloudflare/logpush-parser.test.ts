import { describe, expect, it } from "vitest";

import { parseCloudflareLogpushLines } from "../../src/providers/cloudflare/events/logpush-parser.js";

describe("CloudflareLogpushParser", () => {
  it("parses mixed valid HTTP, DNS, and firewall lines", () => {
    const input = [
      JSON.stringify({
        EdgeStartTimestamp: 1_715_284_800,
        RayID: "ray-http-1",
        ZoneID: "zone-http",
        ClientIP: "203.0.113.10",
        ClientRequestHost: "app.example.com",
        ClientRequestMethod: "GET",
        ClientRequestPath: "/login",
        EdgeResponseStatus: 503,
      }),
      JSON.stringify({
        EdgeStartTimestamp: 1_715_284_900,
        RayID: "ray-dns-1",
        ZoneID: "zone-dns",
        ClientIP: "203.0.113.11",
        QueryName: "api.example.com",
        QueryTypeName: "A",
        ResponseCode: "NXDOMAIN",
      }),
      JSON.stringify({
        Datetime: "2026-05-09T21:00:00.000Z",
        RayID: "ray-fw-1",
        ZoneID: "zone-fw",
        RuleID: "rule-001",
        Action: "block",
        ClientIP: "203.0.113.12",
        ClientRequestHost: "app.example.com",
        ClientRequestPath: "/admin",
      }),
    ].join("\n");

    const result = parseCloudflareLogpushLines(input);
    expect(result.issues).toEqual([]);
    expect(result.events).toHaveLength(3);

    const httpEvent = result.events[0];
    expect(httpEvent.eventType).toBe("http");
    expect(httpEvent.severity).toBe("Medium");
    expect(httpEvent.source).toBe("cloudflare-logpush");
    expect(httpEvent.occurredAt).toBe("2024-05-09T20:00:00.000Z");
    expect(httpEvent.resourceExternalId).toBe("zone-http");
    expect(httpEvent.correlationIds).toContain("ray-http-1");
    expect(httpEvent.url).toBe("https://app.example.com/login");

    const dnsEvent = result.events[1];
    expect(dnsEvent.eventType).toBe("dns");
    expect(dnsEvent.severity).toBe("Medium");
    expect(dnsEvent.domain).toBe("api.example.com");
    expect(dnsEvent.resourceExternalId).toBe("zone-dns");
    expect(dnsEvent.occurredAt).toBe("2024-05-09T20:01:40.000Z");

    const firewallEvent = result.events[2];
    expect(firewallEvent.eventType).toBe("firewall");
    expect(firewallEvent.severity).toBe("High");
    expect(firewallEvent.occurredAt).toBe("2026-05-09T21:00:00.000Z");
    expect(firewallEvent.resourceExternalId).toBe("zone-fw");
    expect(firewallEvent.correlationIds).toEqual(["ray-fw-1", "rule-001"]);
    expect(firewallEvent.subject).toMatchObject({
      metadata: {
        action: "block",
        ruleId: "rule-001",
      },
    });
  });

  it("reports malformed JSON lines and continues parsing", () => {
    const input = [
      '{"EdgeStartTimestamp":1715284800,"ClientRequestMethod":"GET","ZoneID":"zone-ok"}',
      "{not-json}",
      '{"QueryName":"example.com","QueryTypeName":"A","ResponseCode":"NOERROR","ZoneID":"zone-dns"}',
    ].join("\n");

    const result = parseCloudflareLogpushLines(input);

    expect(result.events).toHaveLength(2);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({
      lineNumber: 2,
      reason: "malformed-json",
      line: "{not-json}",
    });
  });

  it("reports unsupported shapes and empty lines deterministically", () => {
    const input = [
      "",
      JSON.stringify({ foo: "bar" }),
      JSON.stringify(["array-not-object"]),
      JSON.stringify({
        QueryName: "valid.example.com",
        QueryTypeName: "A",
        ResponseCode: "NOERROR",
        ZoneID: "zone-good",
      }),
    ].join("\n");

    const result = parseCloudflareLogpushLines(input);

    expect(result.events).toHaveLength(1);
    expect(result.events[0].eventType).toBe("dns");
    expect(result.events[0].severity).toBe("Informational");

    expect(result.issues).toEqual([
      {
        lineNumber: 1,
        reason: "empty-line",
        line: "",
      },
      {
        lineNumber: 2,
        reason: "unsupported-shape",
        line: "{\"foo\":\"bar\"}",
      },
      {
        lineNumber: 3,
        reason: "unsupported-shape",
        line: "[\"array-not-object\"]",
      },
    ]);
  });
});
