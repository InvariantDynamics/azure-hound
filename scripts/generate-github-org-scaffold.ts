import { chmod, cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  buildGitHubCustomPropertyDefinitions,
  buildPlatformRepoManifestEntries,
  buildResourceGroupRepoManifestEntry,
  type PlatformRepoManifestEntry,
  type ResourceGroupBundleManifest,
  type ResourceGroupRepoManifestEntry,
} from "@threat-hound/core";

const DEFAULT_ORG_NAME = "example-azure-iac";
const AUDIT_OUTPUT_ROOT = "audit-output";
const EXPORT_BUNDLE_PREFIX = "opentofu-export-";
const SCAFFOLD_OUTPUT_PREFIX = "github-org-scaffold-";

type CliOptions = {
  bundleDirectory: string;
  orgName: string;
  outputDirectory: string;
};

async function main(): Promise<void> {
  const options = await parseCliArgs(process.argv.slice(2));
  const bundleManifest = await readJson<ResourceGroupBundleManifest>(path.join(options.bundleDirectory, "resource-groups.json"));
  const platformRepos = buildPlatformRepoManifestEntries();
  const resourceGroupRepos = bundleManifest.resourceGroups.map((entry) => buildResourceGroupRepoManifestEntry(entry));
  const allRepos = [...platformRepos, ...resourceGroupRepos];

  await mkdir(options.outputDirectory, { recursive: true });
  await mkdir(path.join(options.outputDirectory, "platform-repos"), { recursive: true });
  await mkdir(path.join(options.outputDirectory, "resource-group-repos"), { recursive: true });

  await scaffoldPlatformRepos(options.outputDirectory, options.orgName, platformRepos);
  await scaffoldResourceGroupRepos(options.outputDirectory, options.orgName, resourceGroupRepos);

  await writeJson(path.join(options.outputDirectory, "platform-repos.json"), platformRepos);
  await writeJson(path.join(options.outputDirectory, "resource-group-repos.json"), resourceGroupRepos);
  await writeJson(path.join(options.outputDirectory, "all-repos.json"), allRepos);
  await writeJson(path.join(options.outputDirectory, "custom-properties.json"), buildGitHubCustomPropertyDefinitions());
  await writeFile(
    path.join(options.outputDirectory, "README.md"),
    renderOutputReadme({
      bundleManifest,
      orgName: options.orgName,
      platformRepos,
      resourceGroupRepos,
      outputDirectory: options.outputDirectory,
    }),
    "utf-8",
  );

  console.log(`GitHub org scaffold written to ${options.outputDirectory}`);
  console.log(`Platform repos: ${platformRepos.length}`);
  console.log(`Resource-group repos: ${resourceGroupRepos.length}`);
}

async function parseCliArgs(args: string[]): Promise<CliOptions> {
  let bundleDirectory: string | null = null;
  let outputDirectory: string | null = null;
  let orgName = DEFAULT_ORG_NAME;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    const next = args[index + 1];

    if (arg === "--bundle" && next) {
      bundleDirectory = path.resolve(next);
      index += 1;
      continue;
    }

    if (arg === "--output" && next) {
      outputDirectory = path.resolve(next);
      index += 1;
      continue;
    }

    if (arg === "--org" && next) {
      orgName = next.trim();
      index += 1;
      continue;
    }

    throw new Error(`Unsupported argument: ${arg}`);
  }

  const resolvedBundleDirectory = bundleDirectory ?? (await findLatestBundleDirectory());
  const resolvedOutputDirectory =
    outputDirectory ??
    path.resolve(process.cwd(), AUDIT_OUTPUT_ROOT, `${SCAFFOLD_OUTPUT_PREFIX}${new Date().toISOString().replace(/[:]/g, "-")}`);

  return {
    bundleDirectory: resolvedBundleDirectory,
    orgName,
    outputDirectory: resolvedOutputDirectory,
  };
}

async function findLatestBundleDirectory(): Promise<string> {
  const auditRoot = path.resolve(process.cwd(), AUDIT_OUTPUT_ROOT);
  const entries = await readdir(auditRoot, { withFileTypes: true });
  const bundleNames = entries
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(EXPORT_BUNDLE_PREFIX))
    .map((entry) => entry.name)
    .sort();

  const latest = bundleNames.at(-1);
  if (!latest) {
    throw new Error(`No ${EXPORT_BUNDLE_PREFIX}* directories were found under ${auditRoot}.`);
  }

  return path.join(auditRoot, latest);
}

async function scaffoldPlatformRepos(
  outputDirectory: string,
  orgName: string,
  repos: PlatformRepoManifestEntry[],
): Promise<void> {
  for (const repo of repos) {
    const repoRoot = path.join(outputDirectory, "platform-repos", repo.repoName);
    await mkdir(path.join(repoRoot, ".github"), { recursive: true });
    await writeFile(path.join(repoRoot, "README.md"), renderPlatformRepoReadme(orgName, repo), "utf-8");
    await writeFile(path.join(repoRoot, "CODEOWNERS"), `* @${orgName}/platform-admins\n`, "utf-8");

    if (repo.repoName === ".github") {
      await mkdir(path.join(repoRoot, ".github", "ISSUE_TEMPLATE"), { recursive: true });
      await writeFile(path.join(repoRoot, "SECURITY.md"), renderSecurityPolicy(), "utf-8");
      await writeFile(path.join(repoRoot, "SUPPORT.md"), renderSupportPolicy(), "utf-8");
      await writeFile(
        path.join(repoRoot, ".github", "ISSUE_TEMPLATE", "config.yml"),
        renderIssueTemplateConfig(),
        "utf-8",
      );
    }

    if (repo.repoName === "platform-workflows") {
      await mkdir(path.join(repoRoot, ".github", "workflows"), { recursive: true });
      await writeFile(path.join(repoRoot, ".github", "workflows", "validate.yml"), renderReusableValidateWorkflow(), "utf-8");
      await writeFile(path.join(repoRoot, ".github", "workflows", "plan.yml"), renderReusablePlanWorkflow(), "utf-8");
      await writeFile(path.join(repoRoot, ".github", "workflows", "import.yml"), renderReusableImportWorkflow(), "utf-8");
      await writeFile(path.join(repoRoot, ".github", "workflows", "apply.yml"), renderReusableApplyWorkflow(), "utf-8");
      await writeFile(
        path.join(repoRoot, ".github", "workflows", "drift-check.yml"),
        renderReusableDriftCheckWorkflow(),
        "utf-8",
      );
      await writeFile(
        path.join(repoRoot, ".github", "workflows", "repo-bootstrap.yml"),
        renderReusableRepoBootstrapWorkflow(),
        "utf-8",
      );
    }

    if (repo.repoName === "platform-policies") {
      await mkdir(path.join(repoRoot, "rulesets"), { recursive: true });
      await writeJson(path.join(repoRoot, "custom-properties.json"), buildGitHubCustomPropertyDefinitions());
      await writeFile(path.join(repoRoot, "rulesets", "README.md"), renderRulesetGuidance(), "utf-8");
    }

    if (repo.repoName === "platform-bootstrap") {
      await mkdir(path.join(repoRoot, "bootstrap"), { recursive: true });
      await writeFile(path.join(repoRoot, "bootstrap", "README.md"), renderBootstrapGuidance(), "utf-8");
    }

    if (repo.repoName === "platform-observability") {
      await mkdir(path.join(repoRoot, "dashboards"), { recursive: true });
      await writeFile(path.join(repoRoot, "dashboards", "README.md"), renderObservabilityGuidance(), "utf-8");
    }

    if (repo.repoName === "platform-runbooks") {
      await mkdir(path.join(repoRoot, "runbooks"), { recursive: true });
      await writeFile(path.join(repoRoot, "runbooks", "README.md"), renderRunbookGuidance(), "utf-8");
    }

    if (repo.repoName === "rg-template") {
      await mkdir(path.join(repoRoot, ".github", "workflows"), { recursive: true });
      await mkdir(path.join(repoRoot, "tofu"), { recursive: true });
      await writeFile(path.join(repoRoot, "playbook.md"), renderTemplatePlaybook(), "utf-8");
      await writeFile(path.join(repoRoot, "import-commands.txt"), "", "utf-8");
      await writeFile(path.join(repoRoot, "tofu", "backend.tf"), renderBackendConfig(), "utf-8");
      await writeFile(path.join(repoRoot, ".github", "workflows", "README.md"), renderTemplateWorkflowReadme(), "utf-8");
    }

    if (repo.repoName === "migration-tracker") {
      await mkdir(path.join(repoRoot, "waves"), { recursive: true });
      await writeFile(path.join(repoRoot, "waves", "README.md"), renderMigrationTrackerGuidance(), "utf-8");
    }
  }
}

async function scaffoldResourceGroupRepos(
  outputDirectory: string,
  orgName: string,
  repos: ResourceGroupRepoManifestEntry[],
): Promise<void> {
  for (const repo of repos) {
    const repoRoot = path.join(outputDirectory, "resource-group-repos", repo.repoName);
    const workflowsRoot = path.join(repoRoot, ".github", "workflows");

    await mkdir(workflowsRoot, { recursive: true });
    await writeFile(path.join(repoRoot, "README.md"), renderResourceGroupRepoReadme(repo), "utf-8");
    await writeFile(path.join(repoRoot, "CODEOWNERS"), renderResourceGroupCodeowners(orgName), "utf-8");

    await copyIfExists(repo.sourcePlaybookPath, path.join(repoRoot, "playbook.md"));
    await copyIfExists(repo.sourceManifestPath, path.join(repoRoot, "export-manifest.json"));
    await copyIfExists(repo.sourceResourceIdsPath, path.join(repoRoot, "resource-ids.txt"));

    if (repo.repoMode !== "disabled-failed-export") {
      await copyIfExists(repo.sourceImportCommandsPath, path.join(repoRoot, "import-commands.txt"));
      await copyIfExists(repo.sourceImportScriptPath, path.join(repoRoot, "import.sh"));
      await copyIfExists(repo.sourceTofuPath, path.join(repoRoot, "tofu"));
      await writeFile(path.join(repoRoot, "tofu", "backend.tf"), renderBackendConfig(), "utf-8");
      await writeFile(path.join(workflowsRoot, "validate.yml"), renderRepoValidateWorkflow(orgName), "utf-8");
      await writeFile(path.join(workflowsRoot, "plan.yml"), renderRepoPlanWorkflow(orgName), "utf-8");
      await writeFile(path.join(workflowsRoot, "import.yml"), renderRepoImportWorkflow(orgName), "utf-8");
      if (repo.applyEnabled) {
        await writeFile(path.join(workflowsRoot, "apply.yml"), renderRepoApplyWorkflow(orgName), "utf-8");
      } else {
        await writeFile(path.join(repoRoot, "APPLY_DISABLED.md"), renderApplyDisabledNotice(repo), "utf-8");
      }
    } else {
      await writeFile(path.join(workflowsRoot, "README.md"), renderDisabledWorkflowNotice(), "utf-8");
    }

    if (repo.repoMode !== "disabled-failed-export") {
      try {
        await chmod(path.join(repoRoot, "import.sh"), 0o755);
      } catch {
        // Ignore chmod for repos that do not carry an import script.
      }
    }
  }
}

async function copyIfExists(sourcePath: string, destinationPath: string): Promise<void> {
  try {
    await cp(sourcePath, destinationPath, {
      recursive: true,
      force: true,
      errorOnExist: false,
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }
}

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf-8")) as T;
}

async function writeJson(filePath: string, value: unknown): Promise<void> {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf-8");
}

function renderOutputReadme(input: {
  bundleManifest: ResourceGroupBundleManifest;
  orgName: string;
  platformRepos: PlatformRepoManifestEntry[];
  resourceGroupRepos: ResourceGroupRepoManifestEntry[];
  outputDirectory: string;
}): string {
  const runnableRepos = input.resourceGroupRepos.filter((repo) => repo.repoMode !== "disabled-failed-export").length;
  const disabledRepos = input.resourceGroupRepos.length - runnableRepos;

  return [
    "# GitHub Org Scaffold Output",
    "",
    `- Organization: ${input.orgName}`,
    `- Tenant: ${input.bundleManifest.tenantName}`,
    `- Subscription: ${input.bundleManifest.subscriptionName} (${input.bundleManifest.subscriptionId})`,
    `- Bundle generated at: ${input.bundleManifest.generatedAt}`,
    `- Output directory: ${input.outputDirectory}`,
    `- Platform repos: ${input.platformRepos.length}`,
    `- Resource-group repos: ${input.resourceGroupRepos.length}`,
    `- Runnable RG repos: ${runnableRepos}`,
    `- Disabled RG repos: ${disabledRepos}`,
    "",
    "## Files",
    "",
    "- `platform-repos.json`: manifest for shared platform repositories",
    "- `resource-group-repos.json`: manifest for per-resource-group repositories",
    "- `all-repos.json`: combined manifest for every repository in the org scaffold",
    "- `custom-properties.json`: GitHub custom property definitions to apply at the org level",
    "- `platform-repos/`: seed content for shared platform repositories",
    "- `resource-group-repos/`: seed content for per-resource-group repositories",
    "",
    "## Notes",
    "",
    "- Failed bundles are scaffolded as disabled placeholder repos with workflow execution intentionally blocked.",
    "- Partial bundles receive validate, plan, and import workflow wiring, but apply remains disabled until manual review is cleared.",
    "- Resource-group repos are generated from the lean artifact set and intentionally exclude `inventory.json` plus exporter logs.",
    "",
  ].join("\n");
}

function renderPlatformRepoReadme(orgName: string, repo: PlatformRepoManifestEntry): string {
  return [
    `# ${repo.repoName}`,
    "",
    repo.description,
    "",
    "## Ownership",
    "",
    `- Owner team: @${orgName}/${repo.ownerTeam}`,
    `- Visibility: ${repo.visibility}`,
    `- Repo kind: ${repo.repoKind}`,
    "",
    "## Purpose",
    "",
    renderPlatformPurpose(repo.repoName),
    "",
  ].join("\n");
}

function renderPlatformPurpose(repoName: PlatformRepoManifestEntry["repoName"]): string {
  switch (repoName) {
    case ".github":
      return "- Central organization defaults and health files. Keep workflow logic elsewhere.";
    case "platform-workflows":
      return "- Reusable GitHub Actions workflows consumed by platform and RG repos.";
    case "platform-policies":
      return "- Versioned standards, custom properties, and policy definitions for the org.";
    case "platform-bootstrap":
      return "- Shared bootstrap assets for Azure OIDC federation and remote state configuration.";
    case "platform-observability":
      return "- Shared reporting patterns for workflow health, drift, and operations visibility.";
    case "platform-runbooks":
      return "- Human-operated recovery and import procedures.";
    case "rg-template":
      return "- Canonical seed repository structure for all resource-group IaC repos.";
    case "migration-tracker":
      return "- Canonical tracking for migration waves, blocked repos, and exception handling.";
  }
}

function renderResourceGroupRepoReadme(repo: ResourceGroupRepoManifestEntry): string {
  const lines = [
    `# ${repo.repoName}`,
    "",
    `- Resource group: ${repo.resourceGroup}`,
    `- Subscription: ${repo.subscriptionId}`,
    `- Export status: ${repo.exportStatus}`,
    `- Repo mode: ${repo.repoMode}`,
    `- Migration wave: ${repo.migrationWave}`,
    `- Manual review resources: ${repo.manualReviewCount}`,
    `- Import commands: ${repo.importCommandCount}`,
    `- Apply enabled: ${repo.applyEnabled ? "yes" : "no"}`,
    "",
    "## Seed Content",
    "",
    "- `tofu/` contains the OpenTofu configuration and backend overlay when the export produced runnable IaC.",
    "- `playbook.md` contains the human import/adoption guidance from the export bundle.",
    "- `export-manifest.json` is the machine-readable snapshot of export status and resource coverage.",
    "- `import.sh` and `import-commands.txt` remain the one-time adoption path for existing Azure resources.",
    "",
    "## Workflow Model",
    "",
  ];

  if (repo.repoMode === "disabled-failed-export") {
    lines.push("- This repo is intentionally blocked until the failed export is remediated.");
  } else if (repo.repoMode === "partial-review-required") {
    lines.push("- Validate, plan, and import flows are scaffolded.");
    lines.push("- Apply remains disabled until manual-review items are resolved.");
  } else {
    lines.push("- Validate, plan, import, and apply flows are scaffolded.");
  }

  lines.push("", "## Source Bundle", "", `- ${repo.bundlePath}`, "");

  return lines.join("\n");
}

function renderResourceGroupCodeowners(orgName: string): string {
  return `* @${orgName}/iac-reviewers\n.github/workflows/* @${orgName}/platform-admins\n`;
}

function renderSecurityPolicy(): string {
  return [
    "# Security Policy",
    "",
    "Report suspected security issues through the approved private reporting channel.",
    "Do not open public issues for credentials, access-control gaps, or production infrastructure exposure.",
    "",
  ].join("\n");
}

function renderSupportPolicy(): string {
  return [
    "# Support",
    "",
    "- Platform repo issues go to the platform-admins team.",
    "- Azure access or break-glass issues must also be documented in the platform-runbooks repo.",
    "",
  ].join("\n");
}

function renderIssueTemplateConfig(): string {
  return [
    "blank_issues_enabled: false",
    "contact_links:",
    "  - name: Platform support",
    "    url: https://github.com/example-azure-iac/platform-runbooks",
    "    about: Use the platform-runbooks repo for operational procedures and escalation guidance.",
    "",
  ].join("\n");
}

function renderRulesetGuidance(): string {
  return [
    "# Ruleset Guidance",
    "",
    "- Start org rulesets in Evaluate mode and move them to Active only after the Wave 1 pilot succeeds.",
    "- Target rulesets via `repo_kind`, `repo_mode`, and `apply_enabled` custom properties where possible.",
    "- Keep workflow and CODEOWNERS changes under stronger review than routine OpenTofu edits.",
    "",
  ].join("\n");
}

function renderBootstrapGuidance(): string {
  return [
    "# Bootstrap Guidance",
    "",
    "- Provision the shared Azure remote-state backend before enabling plan/apply flows.",
    "- Use OIDC federation with GitHub Actions and scope permissions at the resource-group level when possible.",
    "- Record backend naming conventions and required repo variables in this repo before bulk repo onboarding.",
    "",
  ].join("\n");
}

function renderObservabilityGuidance(): string {
  return [
    "# Observability Guidance",
    "",
    "- Track workflow failures, drift detections, and apply/import outcomes centrally.",
    "- Use this repo for shared dashboard definitions, alert routing notes, and operational visibility standards.",
    "",
  ].join("\n");
}

function renderRunbookGuidance(): string {
  return [
    "# Runbook Guidance",
    "",
    "- Store human-run procedures here: import recovery, rollback, Azure login recovery, and break-glass operations.",
    "- Keep repo-specific IaC details in the RG repos and central operating procedures here.",
    "",
  ].join("\n");
}

function renderTemplatePlaybook(): string {
  return [
    "# Resource Group Import Playbook",
    "",
    "Replace this template content with the resource-group-specific playbook emitted by the export bundle.",
    "",
  ].join("\n");
}

function renderTemplateWorkflowReadme(): string {
  return [
    "# Workflow Wiring",
    "",
    "- Each RG repo should call reusable workflows from `platform-workflows`.",
    "- Partial repos should omit `apply.yml` until manual review is cleared.",
    "- Failed repos should carry no runnable workflows.",
    "",
  ].join("\n");
}

function renderMigrationTrackerGuidance(): string {
  return [
    "# Migration Tracking",
    "",
    "- Track Wave 1, Wave 2, Wave 3, and disabled repos separately.",
    "- Record manual-review items and export remediation work here before promoting blocked repos.",
    "",
  ].join("\n");
}

function renderDisabledWorkflowNotice(): string {
  return [
    "# Disabled Workflows",
    "",
    "No runnable workflows are scaffolded for this repo because the source export bundle failed.",
    "",
  ].join("\n");
}

function renderApplyDisabledNotice(repo: ResourceGroupRepoManifestEntry): string {
  return [
    "# Apply Disabled",
    "",
    `Apply is disabled for ${repo.repoName} because the source bundle requires manual review before change execution is allowed.`,
    "",
  ].join("\n");
}

function renderBackendConfig(): string {
  return ['terraform {', '  backend "azurerm" {}', "}", ""].join("\n");
}

function renderRepoValidateWorkflow(orgName: string): string {
  return [
    "name: Validate",
    "",
    "on:",
    "  pull_request:",
    "  workflow_dispatch:",
    "",
    "jobs:",
    "  validate:",
    `    uses: ${orgName}/platform-workflows/.github/workflows/validate.yml@main`,
    "    with:",
    '      tofu_directory: "tofu"',
    "",
  ].join("\n");
}

function renderRepoPlanWorkflow(orgName: string): string {
  return [
    "name: Plan",
    "",
    "on:",
    "  pull_request:",
    "  workflow_dispatch:",
    "",
    "jobs:",
    "  plan:",
    `    uses: ${orgName}/platform-workflows/.github/workflows/plan.yml@main`,
    "    with:",
    '      tofu_directory: "tofu"',
    '      azure_client_id: "${{ vars.AZURE_CLIENT_ID }}"',
    '      azure_tenant_id: "${{ vars.AZURE_TENANT_ID }}"',
    '      azure_subscription_id: "${{ vars.AZURE_SUBSCRIPTION_ID }}"',
    "",
  ].join("\n");
}

function renderRepoImportWorkflow(orgName: string): string {
  return [
    "name: Import",
    "",
    "on:",
    "  workflow_dispatch:",
    "",
    "jobs:",
    "  import:",
    `    uses: ${orgName}/platform-workflows/.github/workflows/import.yml@main`,
    "    with:",
    '      tofu_directory: "tofu"',
    '      azure_client_id: "${{ vars.AZURE_CLIENT_ID }}"',
    '      azure_tenant_id: "${{ vars.AZURE_TENANT_ID }}"',
    '      azure_subscription_id: "${{ vars.AZURE_SUBSCRIPTION_ID }}"',
    "",
  ].join("\n");
}

function renderRepoApplyWorkflow(orgName: string): string {
  return [
    "name: Apply",
    "",
    "on:",
    "  push:",
    "    branches:",
    "      - main",
    "  workflow_dispatch:",
    "",
    "jobs:",
    "  apply:",
    `    uses: ${orgName}/platform-workflows/.github/workflows/apply.yml@main`,
    "    with:",
    '      tofu_directory: "tofu"',
    '      azure_client_id: "${{ vars.AZURE_CLIENT_ID }}"',
    '      azure_tenant_id: "${{ vars.AZURE_TENANT_ID }}"',
    '      azure_subscription_id: "${{ vars.AZURE_SUBSCRIPTION_ID }}"',
    '      environment_name: "apply"',
    "",
  ].join("\n");
}

function renderReusableValidateWorkflow(): string {
  return [
    "name: Reusable Validate",
    "",
    "on:",
    "  workflow_call:",
    "    inputs:",
    "      tofu_directory:",
    "        description: Relative path to the OpenTofu root.",
    "        required: false",
    "        type: string",
    '        default: "tofu"',
    "",
    "jobs:",
    "  validate:",
    "    runs-on: ubuntu-latest",
    "    permissions:",
    "      contents: read",
    "    steps:",
    "      - name: Checkout",
    "        uses: actions/checkout@v4",
    "      - name: Setup OpenTofu",
    "        uses: opentofu/setup-opentofu@v1",
    "        with:",
    "          tofu_wrapper: false",
    "      - name: OpenTofu fmt",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu fmt -check -recursive",
    "      - name: OpenTofu init",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu init -backend=false",
    "      - name: OpenTofu validate",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu validate",
    "",
  ].join("\n");
}

function renderReusablePlanWorkflow(): string {
  return [
    "name: Reusable Plan",
    "",
    "on:",
    "  workflow_call:",
    "    inputs:",
    "      tofu_directory:",
    "        required: false",
    "        type: string",
    '        default: "tofu"',
    "      azure_client_id:",
    "        required: true",
    "        type: string",
    "      azure_tenant_id:",
    "        required: true",
    "        type: string",
    "      azure_subscription_id:",
    "        required: true",
    "        type: string",
    "",
    "jobs:",
    "  plan:",
    "    runs-on: ubuntu-latest",
    "    permissions:",
    "      contents: read",
    "      id-token: write",
    "    steps:",
    "      - name: Checkout",
    "        uses: actions/checkout@v4",
    "      - name: Setup OpenTofu",
    "        uses: opentofu/setup-opentofu@v1",
    "        with:",
    "          tofu_wrapper: false",
    "      - name: Azure login",
    "        uses: azure/login@v2",
    "        with:",
    "          client-id: ${{ inputs.azure_client_id }}",
    "          tenant-id: ${{ inputs.azure_tenant_id }}",
    "          subscription-id: ${{ inputs.azure_subscription_id }}",
    "      - name: OpenTofu init",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu init",
    "      - name: OpenTofu plan",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu plan -no-color | tee ../plan.txt",
    "      - name: Upload plan artifact",
    "        uses: actions/upload-artifact@v4",
    "        with:",
    "          name: tofu-plan",
    "          path: plan.txt",
    "",
  ].join("\n");
}

function renderReusableImportWorkflow(): string {
  return [
    "name: Reusable Import",
    "",
    "on:",
    "  workflow_call:",
    "    inputs:",
    "      tofu_directory:",
    "        required: false",
    "        type: string",
    '        default: "tofu"',
    "      azure_client_id:",
    "        required: true",
    "        type: string",
    "      azure_tenant_id:",
    "        required: true",
    "        type: string",
    "      azure_subscription_id:",
    "        required: true",
    "        type: string",
    "",
    "jobs:",
    "  import:",
    "    runs-on: ubuntu-latest",
    "    permissions:",
    "      contents: read",
    "      id-token: write",
    "    steps:",
    "      - name: Checkout",
    "        uses: actions/checkout@v4",
    "      - name: Setup OpenTofu",
    "        uses: opentofu/setup-opentofu@v1",
    "        with:",
    "          tofu_wrapper: false",
    "      - name: Azure login",
    "        uses: azure/login@v2",
    "        with:",
    "          client-id: ${{ inputs.azure_client_id }}",
    "          tenant-id: ${{ inputs.azure_tenant_id }}",
    "          subscription-id: ${{ inputs.azure_subscription_id }}",
    "      - name: Run import script",
    "        run: |",
    "          chmod +x ./import.sh",
    "          ./import.sh",
    "      - name: Post-import plan",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu plan -no-color",
    "",
  ].join("\n");
}

function renderReusableApplyWorkflow(): string {
  return [
    "name: Reusable Apply",
    "",
    "on:",
    "  workflow_call:",
    "    inputs:",
    "      tofu_directory:",
    "        required: false",
    "        type: string",
    '        default: "tofu"',
    "      azure_client_id:",
    "        required: true",
    "        type: string",
    "      azure_tenant_id:",
    "        required: true",
    "        type: string",
    "      azure_subscription_id:",
    "        required: true",
    "        type: string",
    "      environment_name:",
    "        required: false",
    "        type: string",
    '        default: "apply"',
    "",
    "jobs:",
    "  apply:",
    "    runs-on: ubuntu-latest",
    "    environment: ${{ inputs.environment_name }}",
    "    permissions:",
    "      contents: read",
    "      id-token: write",
    "    steps:",
    "      - name: Checkout",
    "        uses: actions/checkout@v4",
    "      - name: Setup OpenTofu",
    "        uses: opentofu/setup-opentofu@v1",
    "        with:",
    "          tofu_wrapper: false",
    "      - name: Azure login",
    "        uses: azure/login@v2",
    "        with:",
    "          client-id: ${{ inputs.azure_client_id }}",
    "          tenant-id: ${{ inputs.azure_tenant_id }}",
    "          subscription-id: ${{ inputs.azure_subscription_id }}",
    "      - name: OpenTofu init",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu init",
    "      - name: OpenTofu apply",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu apply -auto-approve",
    "",
  ].join("\n");
}

function renderReusableDriftCheckWorkflow(): string {
  return [
    "name: Reusable Drift Check",
    "",
    "on:",
    "  workflow_call:",
    "    inputs:",
    "      tofu_directory:",
    "        required: false",
    "        type: string",
    '        default: "tofu"',
    "      azure_client_id:",
    "        required: true",
    "        type: string",
    "      azure_tenant_id:",
    "        required: true",
    "        type: string",
    "      azure_subscription_id:",
    "        required: true",
    "        type: string",
    "",
    "jobs:",
    "  drift-check:",
    "    runs-on: ubuntu-latest",
    "    permissions:",
    "      contents: read",
    "      id-token: write",
    "    steps:",
    "      - name: Checkout",
    "        uses: actions/checkout@v4",
    "      - name: Setup OpenTofu",
    "        uses: opentofu/setup-opentofu@v1",
    "        with:",
    "          tofu_wrapper: false",
    "      - name: Azure login",
    "        uses: azure/login@v2",
    "        with:",
    "          client-id: ${{ inputs.azure_client_id }}",
    "          tenant-id: ${{ inputs.azure_tenant_id }}",
    "          subscription-id: ${{ inputs.azure_subscription_id }}",
    "      - name: OpenTofu init",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu init",
    "      - name: OpenTofu drift check",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: tofu plan -detailed-exitcode -no-color",
    "",
  ].join("\n");
}

function renderReusableRepoBootstrapWorkflow(): string {
  return [
    "name: Reusable Repo Bootstrap",
    "",
    "on:",
    "  workflow_call:",
    "    inputs:",
    "      tofu_directory:",
    "        required: false",
    "        type: string",
    '        default: "tofu"',
    "",
    "jobs:",
    "  repo-bootstrap:",
    "    runs-on: ubuntu-latest",
    "    permissions:",
    "      contents: read",
    "    steps:",
    "      - name: Checkout",
    "        uses: actions/checkout@v4",
    "      - name: Setup OpenTofu",
    "        uses: opentofu/setup-opentofu@v1",
    "        with:",
    "          tofu_wrapper: false",
    "      - name: Confirm backend overlay exists",
    "        working-directory: ${{ inputs.tofu_directory }}",
    "        run: test -f backend.tf",
    "",
  ].join("\n");
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
