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

describe("open command", () => {
  beforeEach(() => {
    getPortalEntryByKeyMock.mockReset();
    listPortalEntriesMock.mockReset();
    getPoolMock.mockImplementation(() => ({}) as object);
  });

  it("prints the Azure portal URL for azure.portal", async () => {
    getPortalEntryByKeyMock.mockResolvedValue({
      key: "azure.portal",
      url_template: "https://portal.azure.com",
    });
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["open", "azure.portal"]);

    expect(code).toBe(0);
    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(logSpy.mock.calls[0][0]).toBe("https://portal.azure.com");
    expect(getPortalEntryByKeyMock).toHaveBeenCalledTimes(1);
    expect(getPortalEntryByKeyMock.mock.calls[0]?.[1]).toBe("azure.portal");

    logSpy.mockRestore();
  });

  it("returns an error for unknown portal keys", async () => {
    getPortalEntryByKeyMock.mockResolvedValue(null);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["open", "unknown.portal"]);

    expect(code).toBe(1);
    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(errorSpy.mock.calls[0][0]).toBe("Unknown portal key: unknown.portal");
    expect(errorSpy.mock.calls[1][0]).toBe("Usage: threat-hound open <portal-key>");

    errorSpy.mockRestore();
  });

  it("returns a clear error when DATABASE_URL is missing", async () => {
    getPoolMock.mockImplementation(() => {
      throw new Error("DATABASE_URL is required");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["open", "azure.portal"]);

    expect(code).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith(
      "Portal registry unavailable: DATABASE_URL is not configured"
    );

    errorSpy.mockRestore();
  });

  it("returns a generic DB error when portal lookup fails", async () => {
    getPortalEntryByKeyMock.mockRejectedValue(new Error("connect ECONNREFUSED"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run(["open", "azure.portal"]);

    expect(code).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith(
      "Portal registry unavailable: unable to access database"
    );

    errorSpy.mockRestore();
  });
});
