import { describe, expect, it, vi } from "vitest";
import type { ProviderDefinition } from "@threat-hound/contracts";
import {
  run,
  formatProvidersList,
  formatProvidersStatus,
  providersListJson,
  providersStatusJson,
} from "../src/index.js";

function makeProviderFixture(
  overrides: Partial<ProviderDefinition> = {}
): ProviderDefinition {
  return {
    id: "azure",
    displayName: "Microsoft Azure",
    domains: [],
    authProfiles: [],
    collectors: [],
    postureChecks: [],
    portalKeys: [],
    supportsInventory: true,
    supportsEvents: true,
    supportsRemediation: true,
    ...overrides,
  };
}

describe("providers list command", () => {
  it("lists Azure provider in text mode", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["providers", "list"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("PROVIDERS");
    expect(output).toContain("azure");
    expect(output).toContain("Microsoft Azure");
    expect(output).toContain("inventory");

    consoleSpy.mockRestore();
  });

  it("lists providers in JSON mode", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["providers", "list", "--json"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    const parsed = JSON.parse(output);
    expect(parsed.providers).toBeInstanceOf(Array);
    expect(parsed.providers.length).toBeGreaterThan(0);
    const azure = parsed.providers.find((p: { id: string }) => p.id === "azure");
    expect(azure).toBeDefined();
    expect(azure.displayName).toBe("Microsoft Azure");
    expect(azure.capabilities).toContain("inventory");
    expect(azure.capabilities).toContain("events");
    expect(azure.capabilities).toContain("remediation");
    expect(typeof azure.collectors).toBe("number");
    expect(typeof azure.postureChecks).toBe("number");
    expect(typeof azure.authProfiles).toBe("number");

    consoleSpy.mockRestore();
  });

  it("returns stable sorted output", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await run(["providers", "list"]);
    const first = consoleSpy.mock.calls[0][0] as string;

    consoleSpy.mockClear();
    await run(["providers", "list"]);
    const second = consoleSpy.mock.calls[0][0] as string;

    expect(first).toBe(second);
    consoleSpy.mockRestore();
  });
});

describe("providers status command", () => {
  it("shows Azure as available in text mode", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["providers", "status"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("PROVIDER STATUS");
    expect(output).toContain("azure");
    expect(output).toContain("available");

    consoleSpy.mockRestore();
  });

  it("shows provider status in JSON mode", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["providers", "status", "--json"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    const parsed = JSON.parse(output);
    expect(parsed.providers).toBeInstanceOf(Array);
    const azure = parsed.providers.find((p: { id: string }) => p.id === "azure");
    expect(azure).toBeDefined();
    expect(azure.displayName).toBe("Microsoft Azure");
    expect(azure.status).toBe("available");

    consoleSpy.mockRestore();
  });

  it("returns stable sorted output", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await run(["providers", "status"]);
    const first = consoleSpy.mock.calls[0][0] as string;

    consoleSpy.mockClear();
    await run(["providers", "status"]);
    const second = consoleSpy.mock.calls[0][0] as string;

    expect(first).toBe(second);
    consoleSpy.mockRestore();
  });
});

describe("providers malformed subcommand", () => {
  it("returns error for missing subcommand", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const code = await run(["providers"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown providers subcommand");

    errorSpy.mockRestore();
  });

  it("returns error for unknown subcommand", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const code = await run(["providers", "unknown"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown providers subcommand");

    errorSpy.mockRestore();
  });
});

describe("formatProvidersList", () => {
  it("formats a provider with capabilities", () => {
    const providers = [
      makeProviderFixture({
        supportsInventory: true,
        supportsEvents: true,
        supportsRemediation: false,
      }),
    ];
    const text = formatProvidersList(providers);
    expect(text).toContain("azure");
    expect(text).toContain("Microsoft Azure");
    expect(text).toContain("inventory,events");
  });
});

describe("formatProvidersStatus", () => {
  it("formats provider status lines", () => {
    const providers = [makeProviderFixture()];
    const text = formatProvidersStatus(providers);
    expect(text).toContain("azure");
    expect(text).toContain("available");
  });
});

describe("providersListJson", () => {
  it("returns structured JSON shape", () => {
    const providers = [
      makeProviderFixture({
        authProfiles: [{ id: "a", displayName: "A" }],
        collectors: [
          { id: "c1", displayName: "C1", resourceTypes: [] },
          { id: "c2", displayName: "C2", resourceTypes: [] },
        ],
        postureChecks: [{ id: "p1", displayName: "P1" }],
        supportsEvents: false,
      }),
    ];
    const result = providersListJson(providers);
    expect(result).toEqual({
      providers: [
        {
          id: "azure",
          displayName: "Microsoft Azure",
          capabilities: ["inventory", "remediation"],
          collectors: 2,
          postureChecks: 1,
          authProfiles: 1,
        },
      ],
    });
  });
});

describe("providersStatusJson", () => {
  it("returns status JSON shape", () => {
    const providers = [makeProviderFixture()];
    const result = providersStatusJson(providers);
    expect(result).toEqual({
      providers: [
        {
          id: "azure",
          displayName: "Microsoft Azure",
          status: "available",
        },
      ],
    });
  });
});
