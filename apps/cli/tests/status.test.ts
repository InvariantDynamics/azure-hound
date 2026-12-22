import { describe, expect, it, vi } from "vitest";
import { run, formatStatus, checkDatabaseStatus } from "../src/index.js";

describe("status command", () => {
  it("outputs version and provider count", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["status"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("threat-hound v");
    expect(output).toMatch(/providers: \d+/);

    consoleSpy.mockRestore();
  });

  it("reports database as not configured when DATABASE_URL is missing", async () => {
    const originalEnv = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    await run(["status"]);

    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("database: not configured");

    consoleSpy.mockRestore();
    if (originalEnv !== undefined) {
      process.env.DATABASE_URL = originalEnv;
    }
  });

  it("formatStatus produces stable structured output", () => {
    const text = formatStatus("1.2.3", 5, "connected", "2024-01-01");
    expect(text).toBe(
      "threat-hound v1.2.3\nproviders: 5\ndatabase: connected\nlast-audit: 2024-01-01"
    );
  });
});

describe("checkDatabaseStatus", () => {
  it("returns 'not configured' when DATABASE_URL is absent", async () => {
    const originalEnv = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    const status = await checkDatabaseStatus();
    expect(status).toBe("not configured");

    if (originalEnv !== undefined) {
      process.env.DATABASE_URL = originalEnv;
    }
  });
});

describe("run", () => {
  it("returns error code for unknown commands", async () => {
    const consoleSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const code = await run(["unknown"]);

    expect(code).toBe(1);
    expect(consoleSpy.mock.calls[0][0]).toContain("Unknown command");

    consoleSpy.mockRestore();
  });

  it("prints help when no command is given", async () => {
    const consoleSpy = vi
      .spyOn(console, "log")
      .mockImplementation(() => {});
    const code = await run([]);

    expect(code).toBe(0);
    expect(consoleSpy.mock.calls[0][0]).toContain("Usage:");

    consoleSpy.mockRestore();
  });
});
