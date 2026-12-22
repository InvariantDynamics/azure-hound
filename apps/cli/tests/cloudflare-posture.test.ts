import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { run } from "../src/index.js";

const tmpCsvFile = "/tmp/threat-hound-cloudflare-posture.csv";

function cleanup(): void {
  if (existsSync(tmpCsvFile)) {
    unlinkSync(tmpCsvFile);
  }
}

describe("cloudflare posture assess command", () => {
  it("emits markdown by default", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run(["cloudflare", "posture", "assess", "--deterministic"]);

    expect(code).toBe(0);
    const output = logSpy.mock.calls[0][0] as string;
    expect(output).toContain("# Cloudflare Posture Assessment");
    expect(output).toContain("cloudflare.dns.missing-dmarc");

    logSpy.mockRestore();
  });

  it("supports csv format and deterministic timestamps", async () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "cloudflare",
      "posture",
      "assess",
      "--format",
      "csv",
      "--generated-at",
      "2026-02-02T00:00:00.000Z",
      "--observed-at",
      "2026-02-02T00:00:00.000Z",
    ]);

    expect(code).toBe(0);
    const output = logSpy.mock.calls[0][0] as string;
    expect(output).toContain(
      "generatedAt,findingKey,title,severity,status,resourceExternalId,evidenceSummary",
    );
    expect(output).toContain("\"2026-02-02T00:00:00.000Z\"");

    logSpy.mockRestore();
  });

  it("writes report to output file when --output is provided", async () => {
    cleanup();
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    const code = await run([
      "cloudflare",
      "posture",
      "assess",
      "--format",
      "csv",
      "--deterministic",
      "--output",
      tmpCsvFile,
    ]);

    expect(code).toBe(0);
    expect(logSpy.mock.calls[0][0]).toBe(`Report written to ${tmpCsvFile}`);
    expect(existsSync(tmpCsvFile)).toBe(true);
    expect(readFileSync(tmpCsvFile, "utf-8")).toContain(
      "generatedAt,findingKey,title,severity,status,resourceExternalId,evidenceSummary",
    );

    logSpy.mockRestore();
    cleanup();
  });

  it("returns error for invalid format", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const code = await run([
      "cloudflare",
      "posture",
      "assess",
      "--format",
      "json",
    ]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown format");

    errorSpy.mockRestore();
  });
});
