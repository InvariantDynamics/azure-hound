import { afterEach, describe, expect, it, vi } from "vitest";
import { formatSourceConnections, getSourceConnections, run } from "../src/index.js";

const ENV_KEYS = [
  "DATABASE_URL",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_ACCOUNT_ID",
  "OKTA_CLIENT_ORGURL",
  "OKTA_CLIENT_TOKEN",
  "FLY_API_TOKEN",
  "FLY_ORG",
  "SYNADIA_TOKEN",
  "NATS_URL",
] as const;

const originalEnv = new Map<string, string | undefined>();
for (const key of ENV_KEYS) {
  originalEnv.set(key, process.env[key]);
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = originalEnv.get(key);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

describe("sources command", () => {
  it("reports source readiness in text mode", async () => {
    process.env.DATABASE_URL = "postgres://inventory:inventory@localhost:5432/inventory";
    delete process.env.CLOUDFLARE_API_TOKEN;
    delete process.env.CLOUDFLARE_ACCOUNT_ID;
    delete process.env.OKTA_CLIENT_ORGURL;
    delete process.env.OKTA_CLIENT_TOKEN;

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["sources"]);

    expect(code).toBe(0);
    const output = logSpy.mock.calls[0]?.[0] as string;
    expect(output).toContain("SOURCES");
    expect(output).toContain("database\tready");
    expect(output).toContain("cloudflare\tmissing-config");
    expect(output).toContain("okta\tmissing-config");

    logSpy.mockRestore();
  });

  it("reports source readiness in JSON mode", async () => {
    process.env.CLOUDFLARE_API_TOKEN = "token";
    process.env.CLOUDFLARE_ACCOUNT_ID = "account";
    process.env.OKTA_CLIENT_ORGURL = "https://example.okta.com";
    process.env.OKTA_CLIENT_TOKEN = "token";
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["sources", "--json"]);

    expect(code).toBe(0);
    const parsed = JSON.parse(logSpy.mock.calls[0]?.[0] as string) as {
      sources: Array<{ id: string; status: string; configuredEnv: string[] }>;
    };
    expect(parsed.sources.find((source) => source.id === "cloudflare")).toMatchObject({
      status: "ready",
      configuredEnv: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
    });
    expect(parsed.sources.find((source) => source.id === "okta")).toMatchObject({
      status: "ready",
      configuredEnv: ["OKTA_CLIENT_ORGURL", "OKTA_CLIENT_TOKEN"],
    });

    logSpy.mockRestore();
  });
});

describe("source connection formatters", () => {
  it("formats missing env deterministically", () => {
    const text = formatSourceConnections([
      {
        id: "synadia",
        name: "Synadia / NATS",
        purpose: "Backbone",
        status: "missing-config",
        requiredEnv: ["SYNADIA_TOKEN", "NATS_URL"],
        configuredEnv: ["NATS_URL"],
        nextStep: "Set SYNADIA_TOKEN.",
      },
    ]);

    expect(text).toContain("synadia\tmissing-config\tconfigured=NATS_URL\tmissing=SYNADIA_TOKEN\tSet SYNADIA_TOKEN.");
  });

  it("includes product source definitions", () => {
    const ids = getSourceConnections().map((source) => source.id);

    expect(ids).toEqual(["database", "cloudflare", "okta", "fly", "synadia"]);
  });
});
