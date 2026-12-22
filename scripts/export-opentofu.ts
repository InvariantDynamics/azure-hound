import { execFile } from "node:child_process";
import { chmod, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { getPool } from "@threat-hound/data";
import {
  buildResourceGroupBundleName,
  buildTofuImportCommands,
  normalizeArmId,
  parseAztfexportResourceMapping,
  renderOpenTofuBootstrapFile,
  renderResourceGroupExportReadme,
  renderResourceGroupImportPlaybook,
} from "@threat-hound/core";
import { loadWorkspaceEnv } from "./load-env.mjs";

loadWorkspaceEnv(import.meta.url);

const execFileAsync = promisify(execFile);
const ROOT_README_NAME = "README.md";
const RG_MANIFEST_NAME = "export-manifest.json";
const RG_INVENTORY_NAME = "inventory.json";
const IMPORT_SCRIPT_NAME = "import.sh";
const IMPORT_COMMANDS_NAME = "import-commands.txt";
const TOFU_DIRECTORY_NAME = "tofu";
const TOFU_BOOTSTRAP_FILE = "providers.tofu.generated.tf";
const EXPORT_STDOUT_LOG = "aztfexport.stdout.log";
const EXPORT_STDERR_LOG = "aztfexport.stderr.log";
const RESOURCE_GROUP_MANIFEST_NAME = "resource-groups.json";
const RESOURCE_ID_LIST_NAME = "resource-ids.txt";

type AzAccount = {
  id: string;
  name: string;
  tenantId: string;
  tenantDisplayName?: string;
  user?: {
    name?: string;
    type?: string;
  };
};

type ResourceGroupRow = {
  resource_group: string;
  location: string | null;
  resource_count: number;
};

type ResourceRow = {
  id: string;
  subscription_id: string;
  resource_group: string | null;
  type: string;
  name: string;
  location: string;
  tags: Record<string, string>;
  properties: Record<string, unknown> | null;
  first_seen_at: Date;
  last_seen_at: Date;
  snapshot_observed_at: Date | null;
  snapshot_payload: Record<string, unknown> | null;
};

type InventoryResource = {
  id: string;
  subscriptionId: string;
  resourceGroup: string | null;
  type: string;
  name: string;
  location: string;
  tags: Record<string, string>;
  properties: Record<string, unknown>;
  firstSeenAt: string;
  lastSeenAt: string;
  snapshotObservedAt: string | null;
};

type ResourceStatus = "exported" | "skipped" | "manual-review";

type ResourceManifestItem = {
  id: string;
  name: string;
  type: string;
  location: string;
  status: ResourceStatus;
  tfAddress?: string;
  tfResourceType?: string;
  tfResourceName?: string;
  note?: string;
};

type ResourceGroupManifest = {
  subscriptionId: string;
  resourceGroup: string;
  generatedAt: string;
  exportStatus: "exported" | "partial" | "failed";
  location: string | null;
  inventoryCount: number;
  exportedCount: number;
  skippedCount: number;
  manualReviewCount: number;
  importCommandCount: number;
  terraformBootstrapFile: string;
  mappingFile: string | null;
  skippedFile: string | null;
  stdoutLog: string;
  stderrLog: string;
  failureReason: string | null;
  skippedEntries: string[];
  resources: ResourceManifestItem[];
};

type ResourceGroupBundleSummary = {
  subscriptionId: string;
  resourceGroup: string;
  location: string | null;
  directory: string;
  status: "exported" | "partial" | "failed";
  inventoryCount: number;
  exportedCount: number;
  skippedCount: number;
  manualReviewCount: number;
  importCommandCount: number;
  mappingFile: string | null;
  skippedFile: string | null;
  manifestPath: string;
  inventoryPath: string;
  readmePath: string;
  playbookPath: string;
  importScriptPath: string;
  importCommandsPath: string;
  stdoutLogPath: string;
  stderrLogPath: string;
  failureReason: string | null;
};

type ToolConfig = {
  aztfexportBin: string;
  tofuBin: string;
};

async function main(): Promise<void> {
  const tools = await assertRequiredTools();
  const account = await loadCurrentAccount();
  const targetSubscriptionId = resolveTargetSubscriptionId(account);

  if (account.id.toLowerCase() !== targetSubscriptionId) {
    throw new Error(
      `Current Azure CLI subscription ${account.id} does not match target subscription ${targetSubscriptionId}. ` +
        "Switch Azure CLI context or set AZURE_OPENTOFU_EXPORT_SUBSCRIPTION_ID to the active subscription.",
    );
  }

  if (!shouldSkipAudit()) {
    await runFreshAudit(targetSubscriptionId);
  }

  const timestamp = new Date().toISOString().replace(/[:]/g, "-");
  const outputRoot = path.resolve(process.cwd(), process.env.AZURE_OPENTOFU_EXPORT_OUTPUT_ROOT ?? "audit-output");
  const bundleDirectory = path.join(outputRoot, `opentofu-export-${timestamp}`);
  await mkdir(bundleDirectory, { recursive: true });

  const pool = getPool();

  try {
    const resourceGroups = await listResourceGroups(pool, targetSubscriptionId);
    const ungroupedResourceCount = await countUngroupedResources(pool, targetSubscriptionId);

    if (resourceGroups.length === 0) {
      throw new Error(`No resource groups found for subscription ${targetSubscriptionId} in the persisted inventory.`);
    }

    const results: ResourceGroupBundleSummary[] = [];

    for (const resourceGroup of resourceGroups) {
      const resources = await listResourceGroupResources(pool, targetSubscriptionId, resourceGroup.resource_group);
      const result = await exportResourceGroupBundle({
        tools,
        bundleDirectory,
        subscriptionId: targetSubscriptionId,
        resourceGroup: resourceGroup.resource_group,
        location: resourceGroup.location,
        generatedAt: new Date().toISOString(),
        resources,
      });

      results.push(result);
      console.log(
        `[${result.status}] ${result.resourceGroup}: inventory=${result.inventoryCount} exported=${result.exportedCount} skipped=${result.skippedCount} manualReview=${result.manualReviewCount}`,
      );
    }

    const manifestPath = path.join(bundleDirectory, RESOURCE_GROUP_MANIFEST_NAME);
    const readmePath = path.join(bundleDirectory, ROOT_README_NAME);

    await writeJson(manifestPath, {
      generatedAt: new Date().toISOString(),
      tenantId: account.tenantId,
      tenantName: account.tenantDisplayName ?? "unknown",
      subscriptionId: targetSubscriptionId,
      subscriptionName: account.name,
      subscriptionScopedResourcesExcluded: ungroupedResourceCount,
      resourceGroups: results,
    });
    await writeFile(
      readmePath,
      renderSubscriptionReadme({
        account,
        subscriptionId: targetSubscriptionId,
        generatedAt: new Date().toISOString(),
        outputDirectory: bundleDirectory,
        resourceGroups: results,
        ungroupedResourceCount,
      }),
      "utf-8",
    );

    console.log("");
    console.log(`OpenTofu export bundle: ${bundleDirectory}`);
    console.log(`Resource group manifest: ${manifestPath}`);
    console.log(`Subscription README: ${readmePath}`);
    console.log(`Resource groups processed: ${results.length}`);
    console.log(`Subscription-scoped resources excluded: ${ungroupedResourceCount}`);
  } finally {
    await pool.end();
  }
}

async function assertRequiredTools(): Promise<ToolConfig> {
  await assertCommand("az", ["version"]);
  await assertCommand("terraform", ["version"]);

  const aztfexportBin = process.env.AZURE_OPENTOFU_EXPORT_AZTFEXPORT_BIN?.trim() || "aztfexport";
  const tofuBin = process.env.AZURE_OPENTOFU_EXPORT_TOFU_BIN?.trim() || "tofu";

  await assertCommand(aztfexportBin, ["--version"]);
  await assertCommand(tofuBin, ["version"]);

  return {
    aztfexportBin,
    tofuBin,
  };
}

async function assertCommand(command: string, args: string[]): Promise<void> {
  try {
    await execFileAsync(command, args, {
      cwd: process.cwd(),
      env: process.env,
      maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    const detail = formatExecError(error);
    throw new Error(`Required command \`${command}\` is unavailable or unhealthy. ${detail}`);
  }
}

async function loadCurrentAccount(): Promise<AzAccount> {
  const output = await execJson<AzAccount>("az", ["account", "show", "--output", "json"]);
  return output;
}

function resolveTargetSubscriptionId(account: AzAccount): string {
  return (process.env.AZURE_OPENTOFU_EXPORT_SUBSCRIPTION_ID ?? account.id).trim().toLowerCase();
}

function shouldSkipAudit(): boolean {
  return process.env.AZURE_OPENTOFU_EXPORT_SKIP_AUDIT === "1";
}

async function runFreshAudit(subscriptionId: string): Promise<void> {
  console.log(`Refreshing inventory for subscription ${subscriptionId} via npm run audit:local`);

  await execFileAsync("npm", ["run", "audit:local"], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      THREAT_HOUND_AZURE_SUBSCRIPTIONS: subscriptionId,
    },
    maxBuffer: 32 * 1024 * 1024,
  });
}

async function listResourceGroups(pool: ReturnType<typeof getPool>, subscriptionId: string): Promise<ResourceGroupRow[]> {
  const include = normalizeNameSet(process.env.AZURE_OPENTOFU_EXPORT_RESOURCE_GROUPS);
  const exclude = normalizeNameSet(process.env.AZURE_OPENTOFU_EXPORT_EXCLUDE_RESOURCE_GROUPS);

  const result = await pool.query<ResourceGroupRow>(
    `
      SELECT
        resource_group,
        MIN(location) AS location,
        COUNT(*)::int AS resource_count
      FROM resources
      WHERE is_deleted = FALSE
        AND subscription_id = $1
        AND resource_group IS NOT NULL
      GROUP BY resource_group
      ORDER BY resource_group ASC
    `,
    [subscriptionId],
  );

  return result.rows.filter((row) => {
    const normalized = row.resource_group.toLowerCase();
    if (include.size > 0 && !include.has(normalized)) {
      return false;
    }

    return !exclude.has(normalized);
  });
}

async function countUngroupedResources(pool: ReturnType<typeof getPool>, subscriptionId: string): Promise<number> {
  const result = await pool.query<{ count: number }>(
    `
      SELECT COUNT(*)::int AS count
      FROM resources
      WHERE is_deleted = FALSE
        AND subscription_id = $1
        AND resource_group IS NULL
    `,
    [subscriptionId],
  );

  return Number(result.rows[0]?.count ?? 0);
}

async function listResourceGroupResources(
  pool: ReturnType<typeof getPool>,
  subscriptionId: string,
  resourceGroup: string,
): Promise<InventoryResource[]> {
  const result = await pool.query<ResourceRow>(
    `
      SELECT
        r.id,
        r.subscription_id,
        r.resource_group,
        r.type,
        r.name,
        r.location,
        r.tags,
        r.properties,
        r.first_seen_at,
        r.last_seen_at,
        snapshot.observed_at AS snapshot_observed_at,
        snapshot.payload AS snapshot_payload
      FROM resources r
      LEFT JOIN LATERAL (
        SELECT observed_at, payload
        FROM resource_snapshots
        WHERE resource_id = r.id
        ORDER BY observed_at DESC
        LIMIT 1
      ) snapshot ON TRUE
      WHERE r.is_deleted = FALSE
        AND r.subscription_id = $1
        AND r.resource_group = $2
      ORDER BY r.type ASC, r.name ASC, r.id ASC
    `,
    [subscriptionId, resourceGroup],
  );

  return result.rows.map((row) => ({
    id: row.id,
    subscriptionId: row.subscription_id,
    resourceGroup: row.resource_group,
    type: row.type,
    name: row.name,
    location: row.location,
    tags: row.tags ?? {},
    properties: extractProperties(row),
    firstSeenAt: row.first_seen_at.toISOString(),
    lastSeenAt: row.last_seen_at.toISOString(),
    snapshotObservedAt: row.snapshot_observed_at?.toISOString() ?? null,
  }));
}

async function exportResourceGroupBundle(params: {
  tools: ToolConfig;
  bundleDirectory: string;
  subscriptionId: string;
  resourceGroup: string;
  location: string | null;
  generatedAt: string;
  resources: InventoryResource[];
}): Promise<ResourceGroupBundleSummary> {
  const directoryName = buildResourceGroupBundleName(params.subscriptionId, params.resourceGroup);
  const directory = path.join(params.bundleDirectory, directoryName);
  const tofuDirectory = path.join(directory, TOFU_DIRECTORY_NAME);
  const manifestPath = path.join(directory, RG_MANIFEST_NAME);
  const inventoryPath = path.join(directory, RG_INVENTORY_NAME);
  const readmePath = path.join(directory, ROOT_README_NAME);
  const playbookPath = path.join(directory, "playbook.md");
  const importScriptPath = path.join(directory, IMPORT_SCRIPT_NAME);
  const importCommandsPath = path.join(directory, IMPORT_COMMANDS_NAME);
  const resourceIdListPath = path.join(directory, RESOURCE_ID_LIST_NAME);
  const stdoutLogPath = path.join(directory, EXPORT_STDOUT_LOG);
  const stderrLogPath = path.join(directory, EXPORT_STDERR_LOG);

  await mkdir(tofuDirectory, { recursive: true });
  await Promise.all([
    writeJson(inventoryPath, params.resources),
    writeFile(resourceIdListPath, `${params.resources.map((resource) => resource.id).join("\n")}\n`, "utf-8"),
  ]);

  let exportStatus: "exported" | "partial" | "failed" = "failed";
  let failureReason: string | null = null;
  let exportedCount = 0;
  let skippedCount = 0;
  let manualReviewCount = params.resources.length;
  let importCommandCount = 0;
  let mappingRelativePath: string | null = null;
  let skippedRelativePath: string | null = null;
  let skippedEntries: string[] = [];
  let resourceItems: ResourceManifestItem[] = params.resources.map((resource) => ({
    id: resource.id,
    name: resource.name,
    type: resource.type,
    location: resource.location,
    status: "manual-review",
    note: "Not yet classified",
  }));
  let stdoutLog = "";
  let stderrLog = "";
  let commands: string[] = [];

  try {
    const exportResult = await runAztfexport(
      params.tools.aztfexportBin,
      params.subscriptionId,
      resourceIdListPath,
      tofuDirectory,
    );
    stdoutLog = exportResult.stdout;
    stderrLog = exportResult.stderr;
    failureReason = exportResult.failureReason;

    const mappingPath = await findFirstMatchingFile(tofuDirectory, (filePath) => path.basename(filePath) === "aztfexportResourceMapping.json");
    const skippedPath = await findFirstMatchingFile(tofuDirectory, (filePath) => path.basename(filePath) === "aztfexportSkippedResources.txt");

    mappingRelativePath = mappingPath ? path.relative(directory, mappingPath) : null;
    skippedRelativePath = skippedPath ? path.relative(directory, skippedPath) : null;

    const mappings = mappingPath ? parseAztfexportResourceMapping(await readJson(mappingPath)) : [];
    skippedEntries = skippedPath ? await readSkippedEntries(skippedPath) : [];

    await ensureBootstrapFile(tofuDirectory);

    commands = buildTofuImportCommands(mappings).map((command) =>
      command.replace(/^tofu\b/, params.tools.tofuBin),
    );
    importCommandCount = commands.length;

    const mappingById = new Map(mappings.map((mapping) => [normalizeArmId(mapping.resourceId), mapping]));
    const skippedIds = new Set(
      skippedEntries
        .filter((entry) => entry.startsWith("/subscriptions/"))
        .map((entry) => normalizeArmId(entry)),
    );

    resourceItems = params.resources.map((resource) => {
      const normalizedId = normalizeArmId(resource.id);
      const mapping = mappingById.get(normalizedId);

      if (mapping) {
        return {
          id: resource.id,
          name: resource.name,
          type: resource.type,
          location: resource.location,
          status: "exported",
          tfAddress: mapping.tfResourceAddress,
          tfResourceType: mapping.tfResourceType,
          tfResourceName: mapping.tfResourceName,
        };
      }

      if (skippedIds.has(normalizedId)) {
        return {
          id: resource.id,
          name: resource.name,
          type: resource.type,
          location: resource.location,
          status: "skipped",
          note: "Listed in Azure Export for Terraform skipped resources output",
        };
      }

      return {
        id: resource.id,
        name: resource.name,
        type: resource.type,
        location: resource.location,
        status: "manual-review",
        note: "Present in inventory but absent from exported mapping output",
      };
    });

    exportedCount = resourceItems.filter((item) => item.status === "exported").length;
    skippedCount = resourceItems.filter((item) => item.status === "skipped").length;
    manualReviewCount = resourceItems.filter((item) => item.status === "manual-review").length;
    if (failureReason && exportedCount === 0 && skippedCount === 0) {
      exportStatus = "failed";
    } else if (skippedCount > 0 || manualReviewCount > 0 || failureReason) {
      exportStatus = "partial";
    } else {
      exportStatus = "exported";
    }
  } catch (error) {
    failureReason = error instanceof Error ? error.message : "Unknown export failure";
    stderrLog = stderrLog ? `${stderrLog}\n${failureReason}` : failureReason;
  }

  await Promise.all([
    writeFile(stdoutLogPath, stdoutLog, "utf-8"),
    writeFile(stderrLogPath, stderrLog, "utf-8"),
    writeFile(importCommandsPath, renderImportCommands(commands), "utf-8"),
    writeFile(importScriptPath, renderImportScript(commands), "utf-8"),
  ]);
  await chmod(importScriptPath, 0o755);

  const manifest: ResourceGroupManifest = {
    subscriptionId: params.subscriptionId,
    resourceGroup: params.resourceGroup,
    generatedAt: params.generatedAt,
    exportStatus,
    location: params.location,
    inventoryCount: params.resources.length,
    exportedCount,
    skippedCount,
    manualReviewCount,
    importCommandCount,
    terraformBootstrapFile: path.join(TOFU_DIRECTORY_NAME, TOFU_BOOTSTRAP_FILE),
    mappingFile: mappingRelativePath,
    skippedFile: skippedRelativePath,
    stdoutLog: EXPORT_STDOUT_LOG,
    stderrLog: EXPORT_STDERR_LOG,
    failureReason,
    skippedEntries,
    resources: resourceItems,
  };

  await writeJson(manifestPath, manifest);
  await writeFile(
    readmePath,
    renderResourceGroupExportReadme({
      subscriptionId: params.subscriptionId,
      resourceGroup: params.resourceGroup,
      location: params.location,
      generatedAt: params.generatedAt,
      status: exportStatus,
      inventoryCount: params.resources.length,
      exportedCount,
      skippedCount,
      manualReviewCount,
      tofuDirectory: TOFU_DIRECTORY_NAME,
      inventoryPath: RG_INVENTORY_NAME,
      manifestPath: RG_MANIFEST_NAME,
      importScriptPath: IMPORT_SCRIPT_NAME,
      importCommandsPath: IMPORT_COMMANDS_NAME,
      mappingPath: mappingRelativePath,
      skippedPath: skippedRelativePath,
      stdoutLogPath: EXPORT_STDOUT_LOG,
      stderrLogPath: EXPORT_STDERR_LOG,
      failureReason,
    }),
    "utf-8",
  );
  await writeFile(
    playbookPath,
    renderResourceGroupImportPlaybook({
      subscriptionId: params.subscriptionId,
      resourceGroup: params.resourceGroup,
      generatedAt: params.generatedAt,
      importCommandCount,
      status: exportStatus,
      tofuDirectory: TOFU_DIRECTORY_NAME,
      importScriptPath: IMPORT_SCRIPT_NAME,
      importCommandsPath: IMPORT_COMMANDS_NAME,
      skippedCount,
      manualReviewCount,
    }),
    "utf-8",
  );

  return {
    subscriptionId: params.subscriptionId,
    resourceGroup: params.resourceGroup,
    location: params.location,
    directory,
    status: exportStatus,
    inventoryCount: params.resources.length,
    exportedCount,
    skippedCount,
    manualReviewCount,
    importCommandCount,
    mappingFile: mappingRelativePath,
    skippedFile: skippedRelativePath,
    manifestPath,
    inventoryPath,
    readmePath,
    playbookPath,
    importScriptPath,
    importCommandsPath,
    stdoutLogPath,
    stderrLogPath,
    failureReason,
  };
}

async function runAztfexport(
  aztfexportBin: string,
  subscriptionId: string,
  resourceIdListPath: string,
  outputDirectory: string,
): Promise<{ stdout: string; stderr: string; failureReason: string | null }> {
  try {
    const { stdout, stderr } = await execFileAsync(
      aztfexportBin,
      [
        "resource",
        "--non-interactive",
        "--plain-ui",
        "--continue",
        "--hcl-only",
        "--subscription-id",
        subscriptionId,
        "--output-dir",
        outputDirectory,
        `@${resourceIdListPath}`,
      ],
      {
        cwd: outputDirectory,
        env: process.env,
        maxBuffer: 32 * 1024 * 1024,
      },
    );

    return {
      stdout,
      stderr,
      failureReason: null,
    };
  } catch (error) {
    return {
      stdout: getExecOutput(error, "stdout"),
      stderr: getExecOutput(error, "stderr"),
      failureReason: formatExecError(error),
    };
  }
}

async function ensureBootstrapFile(tofuDirectory: string): Promise<void> {
  const tfFiles = await findTfFiles(tofuDirectory);
  const combined = (await Promise.all(tfFiles.map((file) => readFile(file, "utf-8")))).join("\n");

  if (combined.includes('provider "azurerm"') && combined.includes("azurerm")) {
    return;
  }

  await writeFile(path.join(tofuDirectory, TOFU_BOOTSTRAP_FILE), renderOpenTofuBootstrapFile(), "utf-8");
}

async function findTfFiles(directory: string): Promise<string[]> {
  const results: string[] = [];
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      results.push(...(await findTfFiles(fullPath)));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith(".tf")) {
      results.push(fullPath);
    }
  }

  return results;
}

async function findFirstMatchingFile(
  directory: string,
  predicate: (filePath: string) => boolean,
): Promise<string | null> {
  const entries = await readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      const nested = await findFirstMatchingFile(fullPath, predicate);
      if (nested) {
        return nested;
      }
      continue;
    }

    if (entry.isFile() && predicate(fullPath)) {
      return fullPath;
    }
  }

  return null;
}

async function readTrimmedLines(filePath: string): Promise<string[]> {
  const content = await readFile(filePath, "utf-8");
  return content
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);
}

async function readSkippedEntries(filePath: string): Promise<string[]> {
  const lines = await readTrimmedLines(filePath);
  return lines.filter((line) => line !== "Following resources are marked to be skipped:");
}

async function execJson<T>(command: string, args: string[]): Promise<T> {
  const { stdout } = await execFileAsync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    maxBuffer: 32 * 1024 * 1024,
  });

  return JSON.parse(stdout) as T;
}

async function readJson(filePath: string): Promise<unknown> {
  return JSON.parse(await readFile(filePath, "utf-8")) as unknown;
}

async function writeJson(filePath: string, payload: unknown): Promise<void> {
  await writeFile(filePath, JSON.stringify(payload, null, 2), "utf-8");
}

function renderImportCommands(commands: string[]): string {
  return `${commands.join("\n")}${commands.length > 0 ? "\n" : ""}`;
}

function renderImportScript(commands: string[]): string {
  const lines = [
    "#!/usr/bin/env bash",
    "set -euo pipefail",
    "",
    'script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"',
    'tofu_bin="${TOFU_BIN:-tofu}"',
    "",
    `cd "$script_dir/${TOFU_DIRECTORY_NAME}"`,
    '"$tofu_bin" init',
    "",
  ];

  if (commands.length === 0) {
    lines.push('echo "No import commands were generated for this resource group."');
  } else {
    for (const command of commands) {
      lines.push(command.replace(/^.+?\bimport\b/u, '"$tofu_bin" import'));
    }
  }

  lines.push("");
  return lines.join("\n");
}

function renderSubscriptionReadme(params: {
  account: AzAccount;
  subscriptionId: string;
  generatedAt: string;
  outputDirectory: string;
  resourceGroups: ResourceGroupBundleSummary[];
  ungroupedResourceCount: number;
}): string {
  const exported = params.resourceGroups.filter((item) => item.status === "exported").length;
  const partial = params.resourceGroups.filter((item) => item.status === "partial").length;
  const failed = params.resourceGroups.filter((item) => item.status === "failed").length;
  const totalResources = params.resourceGroups.reduce((sum, item) => sum + item.inventoryCount, 0);
  const totalManualReview = params.resourceGroups.reduce((sum, item) => sum + item.manualReviewCount, 0);
  const totalSkipped = params.resourceGroups.reduce((sum, item) => sum + item.skippedCount, 0);

  const lines = [
    "# OpenTofu Export Bundle",
    "",
    `- Tenant: ${params.account.tenantDisplayName ?? params.account.tenantId}`,
    `- Subscription: ${params.account.name} (${params.subscriptionId})`,
    `- Operator: ${params.account.user?.name ?? "unknown"}`,
    `- Generated at: ${params.generatedAt}`,
    `- Output directory: ${params.outputDirectory}`,
    `- Resource groups processed: ${params.resourceGroups.length}`,
    `- Resource groups fully exported: ${exported}`,
    `- Resource groups partially exported: ${partial}`,
    `- Resource groups failed: ${failed}`,
    `- Inventory resources in resource groups: ${totalResources}`,
    `- Skipped resources: ${totalSkipped}`,
    `- Manual review resources: ${totalManualReview}`,
    `- Subscription-scoped resources excluded: ${params.ungroupedResourceCount}`,
    "",
    "## Prerequisites",
    "",
    "- `az` must already be authenticated to the target subscription.",
    "- `aztfexport` must be installed.",
    "- `terraform` must be installed because `aztfexport` shells out to it during export generation.",
    "- `tofu` must be installed for the generated import workflow.",
    "",
    "## Resource Groups",
    "",
    "| Resource Group | Status | Inventory | Exported | Skipped | Manual Review | Directory |",
    "| --- | --- | ---: | ---: | ---: | ---: | --- |",
    ...params.resourceGroups.map(
      (item) =>
        `| ${item.resourceGroup} | ${item.status} | ${item.inventoryCount} | ${item.exportedCount} | ${item.skippedCount} | ${item.manualReviewCount} | \`${path.basename(item.directory)}\` |`,
    ),
    "",
    "## Notes",
    "",
    "- Each resource-group directory contains `inventory.json`, `export-manifest.json`, `README.md`, `playbook.md`, `import.sh`, `import-commands.txt`, and a `tofu/` directory.",
    "- Review failed and partial resource groups before importing state.",
    "- Subscription-scoped resources are intentionally excluded from this per-resource-group workflow.",
    "",
  ];

  return lines.join("\n");
}

function extractProperties(row: ResourceRow): Record<string, unknown> {
  if (row.snapshot_payload && typeof row.snapshot_payload.properties === "object" && row.snapshot_payload.properties !== null) {
    return row.snapshot_payload.properties as Record<string, unknown>;
  }

  return row.properties ?? {};
}

function normalizeNameSet(value: string | undefined): Set<string> {
  return new Set(
    value
      ?.split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean) ?? [],
  );
}

function formatExecError(error: unknown): string {
  if (!(error instanceof Error)) {
    return "Unknown process failure.";
  }

  const stdout = typeof (error as { stdout?: unknown }).stdout === "string" ? String((error as { stdout?: string }).stdout).trim() : "";
  const stderr = typeof (error as { stderr?: unknown }).stderr === "string" ? String((error as { stderr?: string }).stderr).trim() : "";
  const detail = [error.message.trim(), stdout, stderr].filter(Boolean).join(" | ");
  return detail || "Unknown process failure.";
}

function getExecOutput(error: unknown, field: "stdout" | "stderr"): string {
  if (!(error instanceof Error)) {
    return "";
  }

  const value = (error as { stdout?: unknown; stderr?: unknown })[field];
  return typeof value === "string" ? value : "";
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
