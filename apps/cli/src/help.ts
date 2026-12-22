export type CliCommandSafety = "read-only" | "local-write" | "approval-gated" | "external-api";

export type CliCommandRequirement = "database" | "cloudflare-token" | "cloudflare-account" | "agent-manifest" | "mig-state" | "fly-token" | "synadia-token";

export type CliCommandOutputMode = "text" | "json" | "markdown" | "csv" | "file";

export type CliSubcommandHelp = {
  readonly name: string;
  readonly summary: string;
  readonly usage: readonly string[];
  readonly options?: readonly string[];
  readonly safety: CliCommandSafety;
  readonly requirements: readonly CliCommandRequirement[];
  readonly outputModes: readonly CliCommandOutputMode[];
};

export type CliCommandHelp = {
  readonly name: string;
  readonly summary: string;
  readonly usage: readonly string[];
  readonly subcommands?: readonly CliSubcommandHelp[];
  readonly options?: readonly string[];
  readonly safety: CliCommandSafety;
  readonly requirements: readonly CliCommandRequirement[];
  readonly outputModes: readonly CliCommandOutputMode[];
};

export const CLI_COMMANDS: readonly CliCommandHelp[] = [
  {
    name: "status",
    summary: "Show local CLI, provider registry, and database status.",
    usage: ["threat-hound status"],
    safety: "read-only",
    requirements: [],
    outputModes: ["text"],
  },
  {
    name: "commands",
    summary: "List operator command metadata for humans or TUI/automation consumers.",
    usage: ["threat-hound commands [--json]"],
    options: ["--json  Emit machine-readable command metadata."],
    safety: "read-only",
    requirements: [],
    outputModes: ["text", "json"],
  },
  {
    name: "providers",
    summary: "Inspect registered provider definitions and availability.",
    usage: ["threat-hound providers list [--json]", "threat-hound providers status [--json]"],
    subcommands: [
      {
        name: "list",
        summary: "List registered provider definitions and capabilities.",
        usage: ["threat-hound providers list [--json]"],
        options: ["--json  Emit machine-readable JSON."],
        safety: "read-only",
        requirements: [],
        outputModes: ["text", "json"],
      },
      {
        name: "status",
        summary: "Show provider availability from the local registry.",
        usage: ["threat-hound providers status [--json]"],
        options: ["--json  Emit machine-readable JSON."],
        safety: "read-only",
        requirements: [],
        outputModes: ["text", "json"],
      },
    ],
    options: ["--json  Emit machine-readable JSON."],
    safety: "read-only",
    requirements: [],
    outputModes: ["text", "json"],
  },
  {
    name: "sources",
    summary: "Show live-source connection readiness for Cloudflare, Fly.io, Synadia, and local storage.",
    usage: ["threat-hound sources [--json]"],
    options: ["--json  Emit machine-readable source readiness."],
    safety: "read-only",
    requirements: ["database", "cloudflare-token", "cloudflare-account", "fly-token", "synadia-token"],
    outputModes: ["text", "json"],
  },
  {
    name: "open",
    summary: "Resolve a governed portal key to its URL template.",
    usage: ["threat-hound open <portal-key>"],
    safety: "read-only",
    requirements: ["database"],
    outputModes: ["text"],
  },
  {
    name: "portals",
    summary: "List and search governed portal registry entries.",
    usage: ["threat-hound portals list", "threat-hound portals search <query>"],
    subcommands: [
      {
        name: "list",
        summary: "List all governed portal registry entries.",
        usage: ["threat-hound portals list"],
        safety: "read-only",
        requirements: ["database"],
        outputModes: ["text"],
      },
      {
        name: "search",
        summary: "Search portal registry entries by title, provider, or category.",
        usage: ["threat-hound portals search <query>"],
        safety: "read-only",
        requirements: ["database"],
        outputModes: ["text"],
      },
    ],
    safety: "read-only",
    requirements: ["database"],
    outputModes: ["text"],
  },
  {
    name: "report",
    summary: "Export inventory, security, remediation, risk, or SRE reports.",
    usage: ["threat-hound report export <inventory|security|remediation|risk|sre> [--format md|csv] [--output <file>] [--provider <id>]"],
    subcommands: [
      {
        name: "export",
        summary: "Generate report content and optionally write it to a file.",
        usage: ["threat-hound report export <inventory|security|remediation|risk|sre> [--format md|csv] [--output <file>] [--provider <id>]"],
        options: ["--format md|csv", "--output <file>", "--provider <id>"],
        safety: "local-write",
        requirements: [],
        outputModes: ["markdown", "csv", "file"],
      },
    ],
    options: ["--format md|csv", "--output <file>", "--provider <id>"],
    safety: "local-write",
    requirements: [],
    outputModes: ["markdown", "csv", "file"],
  },
  {
    name: "agent",
    summary: "Install generated agent configuration from the canonical manifest.",
    usage: ["threat-hound agent install --target <codex|claude|opencode|kimi> [--repo-root <path>]"],
    subcommands: [
      {
        name: "install",
        summary: "Generate target-specific agent configuration files.",
        usage: ["threat-hound agent install --target <codex|claude|opencode|kimi> [--repo-root <path>]"],
        safety: "local-write",
        requirements: ["agent-manifest"],
        outputModes: ["text", "file"],
      },
    ],
    safety: "local-write",
    requirements: ["agent-manifest"],
    outputModes: ["text", "file"],
  },
  {
    name: "mig",
    summary: "Manage case-scoped Model Interface Gateway instances and tool manifests.",
    usage: [
      "threat-hound mig profiles list",
      "threat-hound mig start --case <id> --profile <profile> [--sources <csv>] [--ttl <duration>]",
      "threat-hound mig status --case <id>",
      "threat-hound mig tools --case <id>",
      "threat-hound mig stop --case <id>",
    ],
    subcommands: [
      {
        name: "profiles list",
        summary: "List available MIG profiles and allowed sources.",
        usage: ["threat-hound mig profiles list"],
        safety: "read-only",
        requirements: [],
        outputModes: ["text"],
      },
      {
        name: "start",
        summary: "Start a case-scoped MIG instance with profile and TTL controls.",
        usage: ["threat-hound mig start --case <id> --profile <profile> [--sources <csv>] [--ttl <duration>]"],
        safety: "approval-gated",
        requirements: ["mig-state"],
        outputModes: ["text"],
      },
      {
        name: "status",
        summary: "Show the active MIG instance for a case.",
        usage: ["threat-hound mig status --case <id>"],
        safety: "read-only",
        requirements: ["mig-state"],
        outputModes: ["text"],
      },
      {
        name: "tools",
        summary: "Show the case-scoped MIG tool manifest.",
        usage: ["threat-hound mig tools --case <id>"],
        safety: "read-only",
        requirements: ["mig-state"],
        outputModes: ["text"],
      },
      {
        name: "stop",
        summary: "Stop a case-scoped MIG instance.",
        usage: ["threat-hound mig stop --case <id>"],
        safety: "approval-gated",
        requirements: ["mig-state"],
        outputModes: ["text"],
      },
    ],
    safety: "approval-gated",
    requirements: ["mig-state"],
    outputModes: ["text"],
  },
  {
    name: "investigate",
    summary: "Create investigation cases and review approval-gated action proposals.",
    usage: [
      "threat-hound investigate start --type <type> --seed <value> [--ticket <id>] [--swarm <name>] [--provider <id>] [--mig <profile>]",
      "threat-hound investigate list [--ticket <id>]",
      "threat-hound investigate show <ticket-or-case-id> [--json]",
      "threat-hound investigate actions <ticket-or-case-id>",
      "threat-hound investigate approve-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]",
      "threat-hound investigate reject-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]",
    ],
    subcommands: [
      {
        name: "start",
        summary: "Create an investigation case with seeds, scope, and optional MIG profile.",
        usage: ["threat-hound investigate start --type <type> --seed <value> [--ticket <id>] [--swarm <name>] [--provider <id>] [--mig <profile>]"],
        safety: "local-write",
        requirements: ["database"],
        outputModes: ["text"],
      },
      {
        name: "list",
        summary: "List investigation cases, optionally filtered by ticket.",
        usage: ["threat-hound investigate list [--ticket <id>]"],
        safety: "read-only",
        requirements: ["database"],
        outputModes: ["text"],
      },
      {
        name: "show",
        summary: "Show a case detail view with seeds and proposed actions for a ticket or case.",
        usage: ["threat-hound investigate show <ticket-or-case-id> [--json]"],
        options: ["--json  Emit machine-readable JSON."],
        safety: "read-only",
        requirements: ["database"],
        outputModes: ["text", "json"],
      },
      {
        name: "actions",
        summary: "List proposed actions for a ticket or case.",
        usage: ["threat-hound investigate actions <ticket-or-case-id>"],
        safety: "read-only",
        requirements: ["database"],
        outputModes: ["text"],
      },
      {
        name: "approve-action",
        summary: "Approve an approval-required action proposal with actor and role context.",
        usage: ["threat-hound investigate approve-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]"],
        safety: "approval-gated",
        requirements: ["database"],
        outputModes: ["text"],
      },
      {
        name: "reject-action",
        summary: "Reject an approval-required action proposal with actor and role context.",
        usage: ["threat-hound investigate reject-action <ticket-or-case-id> <action-id> [--by <user>] [--role <role>] [--pim-role <role>]"],
        safety: "approval-gated",
        requirements: ["database"],
        outputModes: ["text"],
      },
    ],
    safety: "approval-gated",
    requirements: ["database"],
    outputModes: ["text"],
  },
  {
    name: "cloudflare",
    summary: "Run Cloudflare posture checks and security event searches.",
    usage: [
      "threat-hound cloudflare posture assess [--format md|csv] [--output <file>] [--observed-at <iso>] [--generated-at <iso>] [--deterministic]",
      "threat-hound cloudflare gateway search [--account <id>] [--zone <id>] [--user <email>] [--domain <domain>] [--ip <ip>] [--action <action>] [--occurred-after <iso>] [--occurred-before <iso>] [--limit <n>] [--format md|csv] [--output <file>]",
      "threat-hound cloudflare waf events [--zone <id>] [--ip <ip>] [--rule-id <id>] [--action <action>] [--occurred-after <iso>] [--occurred-before <iso>] [--limit <n>] [--format md|csv] [--output <file>]",
    ],
    subcommands: [
      {
        name: "posture assess",
        summary: "Generate a deterministic sample Cloudflare posture report.",
        usage: ["threat-hound cloudflare posture assess [--format md|csv] [--output <file>] [--observed-at <iso>] [--generated-at <iso>] [--deterministic]"],
        safety: "read-only",
        requirements: [],
        outputModes: ["markdown", "csv", "file"],
      },
      {
        name: "gateway search",
        summary: "Search Cloudflare Gateway events with scoped filters.",
        usage: ["threat-hound cloudflare gateway search [--account <id>] [--zone <id>] [--user <email>] [--domain <domain>] [--ip <ip>] [--action <action>] [--occurred-after <iso>] [--occurred-before <iso>] [--limit <n>] [--format md|csv] [--output <file>]"],
        safety: "external-api",
        requirements: ["cloudflare-token", "cloudflare-account"],
        outputModes: ["markdown", "csv", "file"],
      },
      {
        name: "waf events",
        summary: "Search Cloudflare WAF events for a zone with scoped filters.",
        usage: ["threat-hound cloudflare waf events [--zone <id>] [--ip <ip>] [--rule-id <id>] [--action <action>] [--occurred-after <iso>] [--occurred-before <iso>] [--limit <n>] [--format md|csv] [--output <file>]"],
        safety: "external-api",
        requirements: ["cloudflare-token"],
        outputModes: ["markdown", "csv", "file"],
      },
    ],
    safety: "external-api",
    requirements: ["cloudflare-token", "cloudflare-account"],
    outputModes: ["markdown", "csv", "file"],
  },
];

export function getCommandHelp(name: string): CliCommandHelp | undefined {
  return CLI_COMMANDS.find((command) => command.name === name);
}

export function renderRootHelp(version: string): string {
  const lines = [
    `threat-hound v${version}`,
    "",
    "Provider-neutral SecOps operator CLI.",
    "",
    "Usage:",
    "  threat-hound <command> [options]",
    "  threat-hound help [command]",
    "  threat-hound commands [--json]",
    "",
    "Commands:",
  ];

  const width = Math.max(...CLI_COMMANDS.map((command) => command.name.length));
  for (const command of CLI_COMMANDS) {
    lines.push(`  ${command.name.padEnd(width)}  ${command.summary}`);
  }

  lines.push("", "Global options:", "  -h, --help  Show help.");
  return lines.join("\n");
}

export function renderCommandsList(commands: readonly CliCommandHelp[] = CLI_COMMANDS): string {
  const lines = ["COMMANDS"];
  for (const command of commands) {
    const requirements = command.requirements.join(",") || "none";
    const outputModes = command.outputModes.join(",") || "text";
    lines.push(`${command.name}\t${command.safety}\t${requirements}\t${outputModes}\t${command.summary}`);
  }
  lines.push("", "SUBCOMMANDS");
  for (const command of commands) {
    for (const subcommand of command.subcommands ?? []) {
      const requirements = subcommand.requirements.join(",") || "none";
      const outputModes = subcommand.outputModes.join(",") || "text";
      lines.push(`${command.name} ${subcommand.name}\t${command.name}\t${subcommand.safety}\t${requirements}\t${outputModes}\t${subcommand.summary}`);
    }
  }
  return lines.join("\n");
}

export function commandsCatalogJson(commands: readonly CliCommandHelp[] = CLI_COMMANDS): unknown {
  return {
    commands: commands.map((command) => ({
      name: command.name,
      summary: command.summary,
      usage: [...command.usage],
      subcommands: (command.subcommands ?? []).map((subcommand) => ({
        name: subcommand.name,
        summary: subcommand.summary,
        usage: [...subcommand.usage],
        options: [...(subcommand.options ?? [])],
        safety: subcommand.safety,
        requirements: [...subcommand.requirements],
        outputModes: [...subcommand.outputModes],
      })),
      options: [...(command.options ?? [])],
      safety: command.safety,
      requirements: [...command.requirements],
      outputModes: [...command.outputModes],
    })),
  };
}

export function renderCommandHelp(command: CliCommandHelp): string {
  const lines = [command.name, "", command.summary, "", "Usage:"];
  for (const usage of command.usage) {
    lines.push(`  ${usage}`);
  }

  if (command.subcommands && command.subcommands.length > 0) {
    lines.push("", "Subcommands:");
    for (const subcommand of command.subcommands) {
      const requirements = subcommand.requirements.join(",") || "none";
      const outputModes = subcommand.outputModes.join(",") || "text";
      lines.push(`  ${subcommand.name}  ${subcommand.safety}; requires ${requirements}; outputs ${outputModes}`);
      lines.push(`    ${subcommand.summary}`);
    }
  }

  if (command.options && command.options.length > 0) {
    lines.push("", "Options:");
    for (const option of command.options) {
      lines.push(`  ${option}`);
    }
  }

  lines.push("", "Operator metadata:", `  safety: ${command.safety}`);
  lines.push(`  requirements: ${command.requirements.join(", ") || "none"}`);
  lines.push(`  output-modes: ${command.outputModes.join(", ") || "text"}`);

  return lines.join("\n");
}
