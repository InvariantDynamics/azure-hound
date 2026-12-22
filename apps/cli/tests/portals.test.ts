import { beforeEach, describe, expect, it, vi } from "vitest";

const { getPortalEntryByKeyMock, listPortalEntriesMock, getPoolMock } = vi.hoisted(() => ({
  getPortalEntryByKeyMock: vi.fn(),
  listPortalEntriesMock: vi.fn(),
  getPoolMock: vi.fn(() => ({}) as object),
}));

vi.mock("@threat-hound/data", () => ({
  getPool: getPoolMock,
  PortalRegistryRepository: {
    getPortalEntryByKey: getPortalEntryByKeyMock,
    listPortalEntries: listPortalEntriesMock,
  },
}));

import { run } from "../src/index.js";

describe("portals command", () => {
  beforeEach(() => {
    getPortalEntryByKeyMock.mockReset();
    listPortalEntriesMock.mockReset();
    getPoolMock.mockImplementation(() => ({}) as object);
  });

  it("lists portals in deterministic provider/category/key order", async () => {
    listPortalEntriesMock.mockResolvedValue([
      {
        key: "azure.portal.security",
        title: "Security Center",
        provider: "azure",
        category: "security",
        url_template: "https://portal.azure.com/#security",
      },
      {
        key: "aws.console.compute",
        title: "EC2",
        provider: "aws",
        category: "compute",
        url_template: "https://console.aws.amazon.com/ec2",
      },
    ]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["portals", "list"]);

    expect(code).toBe(0);
    expect(listPortalEntriesMock).toHaveBeenCalledTimes(1);
    expect(listPortalEntriesMock.mock.calls[0]?.[1]).toEqual({});
    const output = logSpy.mock.calls[0][0] as string;
    const lines = output.split("\n");
    expect(lines[0]).toBe("PORTALS");
    expect(lines[1]).toContain("aws.console.compute");
    expect(lines[2]).toContain("azure.portal.security");

    logSpy.mockRestore();
  });

  it("searches portals by title/provider/category semantics", async () => {
    listPortalEntriesMock
      .mockResolvedValueOnce([
        {
          key: "azure.portal.security",
          title: "Security Center",
          provider: "azure",
          category: "security",
          url_template: "https://portal.azure.com/#security",
        },
      ])
      .mockResolvedValueOnce([
        {
          key: "azure.portal.security",
          title: "Security Center",
          provider: "azure",
          category: "security",
          url_template: "https://portal.azure.com/#security",
        },
      ])
      .mockResolvedValueOnce([
        {
          key: "azure.portal.identity",
          title: "Identity",
          provider: "azure",
          category: "security",
          url_template: "https://portal.azure.com/#identity",
        },
      ]);
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["portals", "search", "SeCuRiTy"]);

    expect(code).toBe(0);
    expect(listPortalEntriesMock).toHaveBeenCalledTimes(3);
    expect(listPortalEntriesMock.mock.calls[0]?.[1]).toEqual({ search: "security" });
    expect(listPortalEntriesMock.mock.calls[1]?.[1]).toEqual({ provider: "security" });
    expect(listPortalEntriesMock.mock.calls[2]?.[1]).toEqual({ category: "security" });
    const output = logSpy.mock.calls[0][0] as string;
    expect(output).toContain("azure.portal.identity");
    expect(output).toContain("azure.portal.security");

    logSpy.mockRestore();
  });

  it("returns an error when search query is missing", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["portals", "search"]);

    expect(code).toBe(1);
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(errorSpy.mock.calls[0][0]).toBe("Missing search query: (none)");
    expect(errorSpy.mock.calls[1][0]).toBe("Usage: threat-hound portals search <query>");

    errorSpy.mockRestore();
  });

  it("returns clear error when DATABASE_URL is missing for list", async () => {
    getPoolMock.mockImplementation(() => {
      throw new Error("DATABASE_URL is required");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["portals", "list"]);

    expect(code).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith(
      "Portal registry unavailable: DATABASE_URL is not configured"
    );

    errorSpy.mockRestore();
  });

  it("returns generic error when DB query fails", async () => {
    listPortalEntriesMock.mockRejectedValue(new Error("connection terminated"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["portals", "list"]);

    expect(code).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith(
      "Portal registry unavailable: unable to access database"
    );

    errorSpy.mockRestore();
  });
});
