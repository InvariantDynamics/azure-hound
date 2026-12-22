import { describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, unlinkSync } from "node:fs";
import { run } from "../src/index.js";
import {
  generateInventoryReport,
  generateSecurityReport,
  generateRemediationReport,
  generateRiskReport,
  generateSreReport,
  isValidReportType,
  exportReport,
} from "../src/report-export.js";

const tmpFile = "/tmp/threat-hound-report-test-output.md";

function cleanup() {
  if (existsSync(tmpFile)) {
    unlinkSync(tmpFile);
  }
}

describe("report export command", () => {
  it("exports inventory report to stdout by default", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["report", "export", "inventory"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("# Inventory Report");
    expect(output).toContain("Total Resources");

    consoleSpy.mockRestore();
  });

  it("exports security report to stdout", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["report", "export", "security"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("# Security Report");
    expect(output).toContain("finding-1");

    consoleSpy.mockRestore();
  });

  it("exports remediation report to stdout", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["report", "export", "remediation"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("# Remediation Report");
    expect(output).toContain("az storage account update");

    consoleSpy.mockRestore();
  });

  it("exports risk report to stdout", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["report", "export", "risk"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("# Risk Assessment Report");
    expect(output).toContain("Overall Risk Score");

    consoleSpy.mockRestore();
  });

  it("exports sre report to stdout", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["report", "export", "sre"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("# SRE Overview Report");
    expect(output).toContain("Overall Score");

    consoleSpy.mockRestore();
  });

  it("writes report to file when --output is provided", async () => {
    cleanup();
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run([
      "report",
      "export",
      "inventory",
      "--output",
      tmpFile,
    ]);

    expect(code).toBe(0);
    expect(existsSync(tmpFile)).toBe(true);
    const fileContent = readFileSync(tmpFile, "utf-8");
    expect(fileContent).toContain("# Inventory Report");

    consoleSpy.mockRestore();
    cleanup();
  });

  it("supports csv format", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["report", "export", "risk", "--format", "csv"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("section,key,value");

    consoleSpy.mockRestore();
  });

  it("supports --provider option", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run([
      "report",
      "export",
      "inventory",
      "--provider",
      "azure",
    ]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("Provider: azure");

    consoleSpy.mockRestore();
  });

  it("returns error for invalid report type", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const code = await run(["report", "export", "invalid"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown report type");

    errorSpy.mockRestore();
  });

  it("returns error for missing report type", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const code = await run(["report", "export"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown report type");

    errorSpy.mockRestore();
  });

  it("returns error for invalid format", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const code = await run([
      "report",
      "export",
      "inventory",
      "--format",
      "pdf",
    ]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown format");

    errorSpy.mockRestore();
  });

  it("returns error for unknown report subcommand", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const code = await run(["report", "unknown"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown report subcommand");

    errorSpy.mockRestore();
  });
});

describe("isValidReportType", () => {
  it("accepts valid report types", () => {
    expect(isValidReportType("inventory")).toBe(true);
    expect(isValidReportType("security")).toBe(true);
    expect(isValidReportType("remediation")).toBe(true);
    expect(isValidReportType("risk")).toBe(true);
    expect(isValidReportType("sre")).toBe(true);
  });

  it("rejects invalid report types", () => {
    expect(isValidReportType("invalid")).toBe(false);
    expect(isValidReportType("")).toBe(false);
    expect(isValidReportType("cost")).toBe(false);
  });
});

describe("generateInventoryReport", () => {
  it("includes provider scope when given", () => {
    const report = generateInventoryReport("azure");
    expect(report).toContain("Provider: azure");
  });

  it("shows all providers when no provider given", () => {
    const report = generateInventoryReport();
    expect(report).toContain("All providers");
  });
});

describe("generateSecurityReport", () => {
  it("includes sample findings", () => {
    const report = generateSecurityReport();
    expect(report).toContain("Public network access enabled for storeone");
    expect(report).toContain("NSG allows internet ingress: AllowSSH");
  });
});

describe("generateRemediationReport", () => {
  it("includes remediation playbooks", () => {
    const report = generateRemediationReport();
    expect(report).toContain("# Public network access enabled for storeone");
    expect(report).toContain("az storage account update");
  });
});

describe("generateRiskReport", () => {
  it("includes risk assessment metrics", () => {
    const report = generateRiskReport();
    expect(report).toContain("# Risk Assessment Report");
    expect(report).toContain("Attack Surface Risk");
    expect(report).toContain("Security Control Risk");
  });
});

describe("generateSreReport", () => {
  it("includes sre overview metrics", () => {
    const report = generateSreReport();
    expect(report).toContain("# SRE Overview Report");
    expect(report).toContain("Overall Score");
    expect(report).toContain("Grade");
  });
});

describe("exportReport", () => {
  it("returns file path message when output is set", async () => {
    cleanup();
    const result = await exportReport({
      type: "inventory",
      format: "md",
      output: tmpFile,
    });

    expect(result).toContain("Report written to");
    expect(existsSync(tmpFile)).toBe(true);

    cleanup();
  });

  it("returns markdown content by default", async () => {
    const result = await exportReport({ type: "inventory", format: "md" });
    expect(result).toContain("# Inventory Report");
  });

  it("returns csv content when format is csv", async () => {
    const result = await exportReport({ type: "risk", format: "csv" });
    expect(result).toContain("section,key,value");
  });
});
