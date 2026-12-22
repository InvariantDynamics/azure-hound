import { normalizeArmId } from "./arm.js";

export type OpenTofuMappingEntry = {
  resourceId: string;
  tfResourceType: string;
  tfResourceName: string;
  tfResourceAddress: string;
  raw: Record<string, unknown>;
};

export type ResourceGroupExportStatus = "exported" | "partial" | "failed";

export type ResourceGroupExportReadmeInput = {
  subscriptionId: string;
  resourceGroup: string;
  location?: string | null;
  generatedAt: string;
  status: ResourceGroupExportStatus;
  inventoryCount: number;
  exportedCount: number;
  skippedCount: number;
  manualReviewCount: number;
  tofuDirectory: string;
  inventoryPath: string;
  manifestPath: string;
  importScriptPath: string;
  importCommandsPath: string;
  mappingPath?: string | null;
  skippedPath?: string | null;
  stdoutLogPath?: string | null;
  stderrLogPath?: string | null;
  failureReason?: string | null;
};

export type ResourceGroupImportPlaybookInput = {
  subscriptionId: string;
  resourceGroup: string;
  generatedAt: string;
  importCommandCount: number;
  status: ResourceGroupExportStatus;
  tofuDirectory: string;
  importScriptPath: string;
  importCommandsPath: string;
  skippedCount: number;
  manualReviewCount: number;
};

const RESOURCE_ID_FIELDS = [
  "resourceId",
  "resource_id",
  "azureResourceId",
  "azure_resource_id",
  "id",
] as const;

const RESOURCE_TYPE_FIELDS = [
  "terraformResourceType",
  "terraform_resource_type",
  "tfResourceType",
  "tf_resource_type",
  "resourceType",
  "resource_type",
  "type",
] as const;

const RESOURCE_NAME_FIELDS = [
  "terraformResourceName",
  "terraform_resource_name",
  "tfResourceName",
  "tf_resource_name",
  "resourceName",
  "resource_name",
  "name",
] as const;

const RESOURCE_ADDRESS_FIELDS = [
  "terraformResourceAddress",
  "terraform_resource_address",
  "tfResourceAddress",
  "tf_resource_address",
  "resourceAddress",
  "resource_address",
  "address",
] as const;

export function parseAztfexportResourceMapping(input: unknown): OpenTofuMappingEntry[] {
  const parsed = new Map<string, OpenTofuMappingEntry>();

  for (const record of extractMappingRecords(input)) {
    const resourceId = pickString(record, RESOURCE_ID_FIELDS);
    const tfResourceType = pickString(record, RESOURCE_TYPE_FIELDS);
    const tfResourceName = pickString(record, RESOURCE_NAME_FIELDS);
    const explicitAddress = pickString(record, RESOURCE_ADDRESS_FIELDS);

    if (!resourceId) {
      continue;
    }

    const normalizedId = normalizeArmId(resourceId);
    if (!normalizedId.startsWith("/subscriptions/")) {
      continue;
    }

    const { resourceTypeFromAddress, resourceNameFromAddress } = parseAddress(explicitAddress);
    const finalType = tfResourceType ?? resourceTypeFromAddress;
    const finalName = tfResourceName ?? resourceNameFromAddress;

    if (!finalType || !finalName) {
      continue;
    }

    const tfResourceAddress = explicitAddress?.trim() || `${finalType}.${finalName}`;
    const dedupeKey = `${normalizedId}::${tfResourceAddress}`;

    if (!parsed.has(dedupeKey)) {
      parsed.set(dedupeKey, {
        resourceId: normalizedId,
        tfResourceType: finalType,
        tfResourceName: finalName,
        tfResourceAddress,
        raw: record,
      });
    }
  }

  return [...parsed.values()].sort((left, right) =>
    left.tfResourceAddress.localeCompare(right.tfResourceAddress) || left.resourceId.localeCompare(right.resourceId),
  );
}

export function buildTofuImportCommands(mappings: OpenTofuMappingEntry[]): string[] {
  return mappings
    .slice()
    .sort((left, right) =>
      left.tfResourceAddress.localeCompare(right.tfResourceAddress) || left.resourceId.localeCompare(right.resourceId),
    )
    .map((mapping) => `tofu import ${shellQuote(mapping.tfResourceAddress)} ${shellQuote(mapping.resourceId)}`);
}

export function slugifyFileSegment(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return slug || "default";
}

export function buildResourceGroupBundleName(subscriptionId: string, resourceGroup: string): string {
  return `${slugifyFileSegment(subscriptionId)}-${slugifyFileSegment(resourceGroup)}`;
}

export function renderOpenTofuBootstrapFile(): string {
  return [
    "terraform {",
    "  required_providers {",
    '    azurerm = {',
    '      source = "hashicorp/azurerm"',
    "    }",
    "  }",
    "}",
    "",
    'provider "azurerm" {',
    "  features {}",
    "}",
    "",
  ].join("\n");
}

export function renderResourceGroupExportReadme(input: ResourceGroupExportReadmeInput): string {
  const lines = [
    `# OpenTofu Export Bundle: ${input.resourceGroup}`,
    "",
    `- Subscription: ${input.subscriptionId}`,
    `- Resource group: ${input.resourceGroup}`,
    `- Location: ${input.location ?? "unknown"}`,
    `- Generated at: ${input.generatedAt}`,
    `- Status: ${input.status}`,
    `- Inventory resources: ${input.inventoryCount}`,
    `- Exported resources: ${input.exportedCount}`,
    `- Skipped resources: ${input.skippedCount}`,
    `- Manual review resources: ${input.manualReviewCount}`,
    "",
    "## Files",
    "",
    `- \`tofu/\`: generated HCL intended for OpenTofu init/import`,
    `- \`${input.inventoryPath}\`: resource inventory snapshot for this resource group`,
    `- \`${input.manifestPath}\`: machine-readable export manifest`,
    `- \`${input.importScriptPath}\`: executable import workflow`,
    `- \`${input.importCommandsPath}\`: plain-text import commands`,
  ];

  if (input.mappingPath) {
    lines.push(`- \`${input.mappingPath}\`: Azure Export for Terraform mapping file`);
  }

  if (input.skippedPath) {
    lines.push(`- \`${input.skippedPath}\`: skipped resources emitted by Azure Export for Terraform`);
  }

  if (input.stdoutLogPath) {
    lines.push(`- \`${input.stdoutLogPath}\`: exporter stdout log`);
  }

  if (input.stderrLogPath) {
    lines.push(`- \`${input.stderrLogPath}\`: exporter stderr log`);
  }

  lines.push("", "## Notes", "");

  if (input.failureReason) {
    lines.push(`- Failure reason: ${input.failureReason}`);
  }

  lines.push(`- Run imports from \`${input.tofuDirectory}\` or invoke \`${input.importScriptPath}\` from this directory.`);
  lines.push("- Review skipped and manual-review resources before assuming the resource group is fully codified.");
  lines.push("- Azure Export for Terraform requires a `terraform` binary for export generation even though imports are emitted for `tofu`.");
  lines.push("");

  return lines.join("\n");
}

export function renderResourceGroupImportPlaybook(input: ResourceGroupImportPlaybookInput): string {
  const lines = [
    `# Import Playbook: ${input.resourceGroup}`,
    "",
    `- Subscription: ${input.subscriptionId}`,
    `- Resource group: ${input.resourceGroup}`,
    `- Generated at: ${input.generatedAt}`,
    `- Export status: ${input.status}`,
    `- Import commands: ${input.importCommandCount}`,
    `- Skipped resources: ${input.skippedCount}`,
    `- Manual review resources: ${input.manualReviewCount}`,
    "",
    "## Prechecks",
    "",
    "- Confirm `az account show` still points to the intended subscription.",
    "- Confirm `tofu version` succeeds and provider credentials resolve for AzureRM.",
    "- Review the generated HCL and manifest before importing state.",
    "",
    "## Execution",
    "",
    `1. From the resource-group bundle directory, review \`${input.importCommandsPath}\` and \`${input.importScriptPath}\`.`,
    `2. Change into \`${input.tofuDirectory}\` and run \`tofu init\`, or stay in the bundle directory and run \`${input.importScriptPath}\`.`,
    "3. Run `tofu state list` and verify the imported addresses match expectations.",
    "4. Run `tofu plan` and inspect any remaining drift before adopting the bundle.",
    "",
    "## Failure Modes",
    "",
    "- If imports fail due to missing provider schema or auth, stop and fix environment issues before retrying.",
    "- If `tofu plan` shows destructive or replacement actions, do not apply until the generated HCL is reviewed and corrected.",
    "- Treat skipped and manual-review resources as unsupported until they are modeled explicitly.",
    "",
  ];

  return lines.join("\n");
}

function extractMappingRecords(input: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(input)) {
    return input.filter(isRecord);
  }

  if (!isRecord(input)) {
    return [];
  }

  const resources = input.resources;
  if (Array.isArray(resources)) {
    return resources.filter(isRecord);
  }

  const value = input.value;
  if (Array.isArray(value)) {
    return value.filter(isRecord);
  }

  return Object.values(input).filter(isRecord);
}

function pickString(record: Record<string, unknown>, fields: readonly string[]): string | undefined {
  for (const field of fields) {
    const value = record[field];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return undefined;
}

function parseAddress(address?: string): { resourceTypeFromAddress?: string; resourceNameFromAddress?: string } {
  if (!address) {
    return {};
  }

  const parts = address
    .split(".")
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length < 2) {
    return {};
  }

  return {
    resourceTypeFromAddress: parts.at(-2),
    resourceNameFromAddress: parts.at(-1),
  };
}

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", `'\"'\"'`)}'`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
