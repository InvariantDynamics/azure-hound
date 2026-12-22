import { describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, symlinkSync, unlinkSync } from "node:fs";
import { resolve } from "node:path";
import { CLI_COMMANDS, commandsCatalogJson, renderCommandHelp, renderCommandsList, renderRootHelp } from "../src/help.js";
import { isDirectCliEntrypoint, run } from "../src/index.js";

describe("help command", () => {
  it("prints root help for --help", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["--help"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("Provider-neutral SecOps operator CLI");
    expect(output).toContain("Usage:");
    expect(output).toContain("Commands:");
    expect(output).toContain("investigate");
    expect(output).toContain("cloudflare");

    consoleSpy.mockRestore();
  });

  it("prints root help for help without a target", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["help"]);

    expect(code).toBe(0);
    expect(consoleSpy.mock.calls[0][0]).toContain("threat-hound v");

    consoleSpy.mockRestore();
  });

  it("prints command help for help target", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["help", "investigate"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("investigate");
    expect(output).toContain("approve-action");
    expect(output).toContain("reject-action");

    consoleSpy.mockRestore();
  });

  it("prints command help for command --help", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["mig", "--help"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("Model Interface Gateway");
    expect(output).toContain("profiles list");

    consoleSpy.mockRestore();
  });

  it("returns an error for unknown help targets", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const code = await run(["help", "unknown"]);

    expect(code).toBe(1);
    expect(errorSpy.mock.calls[0][0]).toContain("Unknown command: unknown");

    errorSpy.mockRestore();
  });
});

describe("help renderers", () => {
  const dispatchedCommands = [
    "commands",
    "status",
    "sources",
    "providers",
    "open",
    "portals",
    "report",
    "agent",
    "mig",
    "investigate",
    "cloudflare",
  ];

  it("has catalog metadata for every dispatched top-level command", () => {
    expect(CLI_COMMANDS.map((command) => command.name).sort()).toEqual(dispatchedCommands.sort());
  });

  it("classifies every command for operator surfaces", () => {
    for (const command of CLI_COMMANDS) {
      expect(command.summary.length).toBeGreaterThan(0);
      expect(command.usage.length).toBeGreaterThan(0);
      expect(command.safety).toMatch(/^(read-only|local-write|approval-gated|external-api)$/);
      expect(command.requirements).toBeInstanceOf(Array);
      expect(command.outputModes.length).toBeGreaterThan(0);
      for (const subcommand of command.subcommands ?? []) {
        expect(subcommand.summary.length).toBeGreaterThan(0);
        expect(subcommand.usage.length).toBeGreaterThan(0);
        expect(subcommand.safety).toMatch(/^(read-only|local-write|approval-gated|external-api)$/);
        expect(subcommand.requirements).toBeInstanceOf(Array);
        expect(subcommand.outputModes.length).toBeGreaterThan(0);
      }
    }
  });

  it("renders every catalog command in root help", () => {
    const text = renderRootHelp("1.2.3");
    for (const command of CLI_COMMANDS) {
      expect(text).toContain(command.name);
      expect(text).toContain(command.summary);
    }
  });

  it("renders command usage and options", () => {
    const report = CLI_COMMANDS.find((command) => command.name === "report");
    expect(report).toBeDefined();
    const text = renderCommandHelp(report!);

    expect(text).toContain("threat-hound report export");
    expect(text).toContain("--format md|csv");
    expect(text).toContain("--output <file>");
    expect(text).toContain("safety: local-write");
    expect(text).toContain("export  local-write; requires none; outputs markdown,csv,file");
  });

  it("renders stable tabular command metadata", () => {
    const text = renderCommandsList();

    expect(text).toContain("COMMANDS");
    expect(text).toContain("investigate\tapproval-gated\tdatabase\ttext");
    expect(text).toContain("sources\tread-only\tdatabase,cloudflare-token,cloudflare-account,fly-token,synadia-token\ttext,json");
    expect(text).toContain("cloudflare\texternal-api\tcloudflare-token,cloudflare-account");
    expect(text).toContain("SUBCOMMANDS");
    expect(text).toContain("cloudflare posture assess\tcloudflare\tread-only\tnone\tmarkdown,csv,file");
    expect(text).toContain("investigate show\tinvestigate\tread-only\tdatabase\ttext,json");
    expect(text).toContain("investigate approve-action\tinvestigate\tapproval-gated\tdatabase\ttext");
  });

  it("returns stable machine-readable command and subcommand metadata", () => {
    const catalog = commandsCatalogJson() as {
      commands: Array<{
        name: string;
        subcommands: Array<{
          name: string;
          summary: string;
          usage: string[];
          options: string[];
          safety: string;
          requirements: string[];
          outputModes: string[];
        }>;
      }>;
    };

    expect(catalog.commands.map((command) => command.name)).toEqual(CLI_COMMANDS.map((command) => command.name));
    const investigate = catalog.commands.find((command) => command.name === "investigate");
    expect(investigate?.subcommands.find((subcommand) => subcommand.name === "show")).toMatchObject({
      safety: "read-only",
      requirements: ["database"],
      outputModes: ["text", "json"],
    });
    expect(investigate?.subcommands.find((subcommand) => subcommand.name === "approve-action")).toEqual({
      name: "approve-action",
      summary: "Approve an approval-required action proposal with actor and role context.",
      usage: ["threat-hound investigate approve-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]"],
      options: [],
      safety: "approval-gated",
      requirements: ["database"],
      outputModes: ["text"],
    });
    const cloudflare = catalog.commands.find((command) => command.name === "cloudflare");
    expect(cloudflare?.subcommands.find((subcommand) => subcommand.name === "posture assess")).toMatchObject({
      safety: "read-only",
      requirements: [],
      outputModes: ["markdown", "csv", "file"],
    });
  });
});

describe("commands command", () => {
  it("prints command metadata in text mode", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["commands"]);

    expect(code).toBe(0);
    const output = consoleSpy.mock.calls[0][0] as string;
    expect(output).toContain("COMMANDS");
    expect(output).toContain("commands\tread-only\tnone\ttext,json");

    consoleSpy.mockRestore();
  });

  it("prints command metadata in JSON mode", async () => {
    const consoleSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await run(["commands", "--json"]);

    expect(code).toBe(0);
    const parsed = JSON.parse(consoleSpy.mock.calls[0][0] as string);
    expect(parsed.commands).toBeInstanceOf(Array);
    expect(parsed.commands.find((command: { name: string }) => command.name === "investigate")).toMatchObject({
      safety: "approval-gated",
      requirements: ["database"],
    });

    consoleSpy.mockRestore();
  });
});

describe("packaged bin", () => {
  it("recognizes an npm-style symlink as the direct entrypoint", () => {
    const repoRoot = resolve(import.meta.dirname, "../../..");
    const binDir = resolve(repoRoot, "node_modules/.bin");
    const source = resolve(repoRoot, "apps/cli/src/index.ts");
    const link = resolve(binDir, "threat-hound-test");

    mkdirSync(binDir, { recursive: true });
    if (existsSync(link)) {
      unlinkSync(link);
    }
    symlinkSync(source, link);

    expect(isDirectCliEntrypoint(link)).toBe(true);
  });
});
