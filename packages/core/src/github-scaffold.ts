import { slugifyFileSegment } from "./opentofu-export.js";

export type ResourceGroupBundleStatus = "exported" | "partial" | "failed";

export type ResourceGroupBundleSummary = {
  subscriptionId: string;
  resourceGroup: string;
  location: string | null;
  directory: string;
  status: ResourceGroupBundleStatus;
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

export type ResourceGroupBundleManifest = {
  generatedAt: string;
  tenantId: string;
  tenantName: string;
  subscriptionId: string;
  subscriptionName: string;
  subscriptionScopedResourcesExcluded: number;
  resourceGroups: ResourceGroupBundleSummary[];
};

export type GitHubRepoMode = "runnable" | "partial-review-required" | "disabled-failed-export";
export type GitHubMigrationWave = "wave-1" | "wave-2" | "wave-3" | "disabled";

export type PlatformRepoName =
  | ".github"
  | "platform-workflows"
  | "platform-policies"
  | "platform-bootstrap"
  | "platform-observability"
  | "platform-runbooks"
  | "rg-template"
  | "migration-tracker";

export type PlatformRepoManifestEntry = {
  repoName: PlatformRepoName;
  repoKind: "shared-platform";
  ownerTeam: string;
  bootstrapMode: "seed";
  visibility: "private";
  description: string;
};

export type ResourceGroupRepoManifestEntry = {
  repoName: string;
  repoKind: "azure-rg-iac";
  ownerTeam: string;
  visibility: "private";
  resourceGroup: string;
  subscriptionId: string;
  bundlePath: string;
  exportStatus: ResourceGroupBundleStatus;
  manualReviewCount: number;
  importCommandCount: number;
  repoMode: GitHubRepoMode;
  migrationWave: GitHubMigrationWave;
  applyEnabled: boolean;
  sourceReadmePath: string;
  sourcePlaybookPath: string;
  sourceManifestPath: string;
  sourceImportScriptPath: string;
  sourceImportCommandsPath: string;
  sourceResourceIdsPath: string;
  sourceTofuPath: string;
};

export type GitHubCustomPropertyDefinition = {
  propertyName: string;
  valueType: "string" | "single_select" | "true_false";
  description: string;
  allowedValues?: string[];
  defaultValue?: string;
};

const EXCEPTION_WAVE_RESOURCE_GROUPS = new Set(["sharegate", "rg-bittitan-prd", "veeam", "engineering"]);

export function buildPlatformRepoManifestEntries(): PlatformRepoManifestEntry[] {
  return [
    {
      repoName: ".github",
      repoKind: "shared-platform",
      ownerTeam: "platform-admins",
      bootstrapMode: "seed",
      visibility: "private",
      description: "Organization defaults, templates, and health files.",
    },
    {
      repoName: "platform-workflows",
      repoKind: "shared-platform",
      ownerTeam: "platform-admins",
      bootstrapMode: "seed",
      visibility: "private",
      description: "Reusable GitHub Actions workflows for validate, plan, import, and apply flows.",
    },
    {
      repoName: "platform-policies",
      repoKind: "shared-platform",
      ownerTeam: "platform-admins",
      bootstrapMode: "seed",
      visibility: "private",
      description: "Policy-as-code, custom property definitions, and standards for the organization.",
    },
    {
      repoName: "platform-bootstrap",
      repoKind: "shared-platform",
      ownerTeam: "platform-admins",
      bootstrapMode: "seed",
      visibility: "private",
      description: "Azure OIDC, remote state backend, and bootstrap assets shared across RG repos.",
    },
    {
      repoName: "platform-observability",
      repoKind: "shared-platform",
      ownerTeam: "platform-admins",
      bootstrapMode: "seed",
      visibility: "private",
      description: "Operational visibility, drift reporting, and workflow monitoring patterns.",
    },
    {
      repoName: "platform-runbooks",
      repoKind: "shared-platform",
      ownerTeam: "platform-admins",
      bootstrapMode: "seed",
      visibility: "private",
      description: "Human-operated procedures for import, rollback, and break-glass operations.",
    },
    {
      repoName: "rg-template",
      repoKind: "shared-platform",
      ownerTeam: "platform-admins",
      bootstrapMode: "seed",
      visibility: "private",
      description: "Seed repository content used for every Azure resource-group IaC repo.",
    },
    {
      repoName: "migration-tracker",
      repoKind: "shared-platform",
      ownerTeam: "platform-admins",
      bootstrapMode: "seed",
      visibility: "private",
      description: "Canonical tracking for migration waves, exceptions, and blocked resource groups.",
    },
  ];
}

export function buildGitHubCustomPropertyDefinitions(): GitHubCustomPropertyDefinition[] {
  return [
    {
      propertyName: "repo_kind",
      valueType: "single_select",
      description: "High-level repository category used for policy targeting.",
      allowedValues: ["azure-rg-iac", "shared-platform"],
    },
    {
      propertyName: "resource_group",
      valueType: "string",
      description: "Azure resource group name associated with this repository.",
    },
    {
      propertyName: "subscription_id",
      valueType: "string",
      description: "Azure subscription identifier associated with this repository.",
    },
    {
      propertyName: "export_status",
      valueType: "single_select",
      description: "Status emitted by the OpenTofu export bundle.",
      allowedValues: ["exported", "partial", "failed"],
    },
    {
      propertyName: "manual_review_count",
      valueType: "string",
      description: "Number of bundle resources that still require manual review.",
    },
    {
      propertyName: "migration_wave",
      valueType: "single_select",
      description: "Assigned migration wave for repo onboarding.",
      allowedValues: ["wave-1", "wave-2", "wave-3", "disabled"],
    },
    {
      propertyName: "apply_enabled",
      valueType: "true_false",
      description: "Whether apply workflows are allowed for this repository.",
      defaultValue: "false",
    },
    {
      propertyName: "runner_model",
      valueType: "single_select",
      description: "Runner class used by default for repository workflows.",
      allowedValues: ["github-hosted"],
      defaultValue: "github-hosted",
    },
    {
      propertyName: "repo_mode",
      valueType: "single_select",
      description: "Operational mode for the repository.",
      allowedValues: ["runnable", "partial-review-required", "disabled-failed-export"],
    },
  ];
}

export function buildResourceGroupRepoName(resourceGroup: string): string {
  const slug = slugifyFileSegment(resourceGroup);
  return slug.startsWith("rg-") ? slug : `rg-${slug}`;
}

export function classifyResourceGroupRepoMode(
  input: Pick<ResourceGroupBundleSummary, "status" | "manualReviewCount" | "importCommandCount">,
): GitHubRepoMode {
  if (input.status === "failed" || input.importCommandCount <= 0) {
    return "disabled-failed-export";
  }

  if (input.status === "partial" || input.manualReviewCount > 0) {
    return "partial-review-required";
  }

  return "runnable";
}

export function classifyResourceGroupMigrationWave(
  input: Pick<ResourceGroupBundleSummary, "resourceGroup" | "status" | "manualReviewCount" | "importCommandCount">,
): GitHubMigrationWave {
  const mode = classifyResourceGroupRepoMode(input);

  if (mode === "disabled-failed-export") {
    return "disabled";
  }

  if (EXCEPTION_WAVE_RESOURCE_GROUPS.has(input.resourceGroup)) {
    return "wave-3";
  }

  if (input.status === "exported" && input.manualReviewCount === 0 && input.importCommandCount <= 50) {
    return "wave-1";
  }

  return "wave-2";
}

export function buildResourceGroupRepoManifestEntry(
  input: ResourceGroupBundleSummary,
  options?: {
    ownerTeam?: string;
  },
): ResourceGroupRepoManifestEntry {
  const repoMode = classifyResourceGroupRepoMode(input);
  const sourceResourceIdsPath = `${input.directory}/resource-ids.txt`;
  const sourceTofuPath = `${input.directory}/tofu`;

  return {
    repoName: buildResourceGroupRepoName(input.resourceGroup),
    repoKind: "azure-rg-iac",
    ownerTeam: options?.ownerTeam ?? "iac-reviewers",
    visibility: "private",
    resourceGroup: input.resourceGroup,
    subscriptionId: input.subscriptionId,
    bundlePath: input.directory,
    exportStatus: input.status,
    manualReviewCount: input.manualReviewCount,
    importCommandCount: input.importCommandCount,
    repoMode,
    migrationWave: classifyResourceGroupMigrationWave(input),
    applyEnabled: repoMode === "runnable",
    sourceReadmePath: input.readmePath,
    sourcePlaybookPath: input.playbookPath,
    sourceManifestPath: input.manifestPath,
    sourceImportScriptPath: input.importScriptPath,
    sourceImportCommandsPath: input.importCommandsPath,
    sourceResourceIdsPath,
    sourceTofuPath,
  };
}
