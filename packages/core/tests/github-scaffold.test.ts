import { describe, expect, it } from "vitest";
import {
  buildGitHubCustomPropertyDefinitions,
  buildPlatformRepoManifestEntries,
  buildResourceGroupRepoManifestEntry,
  buildResourceGroupRepoName,
  classifyResourceGroupMigrationWave,
  classifyResourceGroupRepoMode,
} from "../src/github-scaffold.js";

describe("buildPlatformRepoManifestEntries", () => {
  it("returns the expected shared platform repo set", () => {
    const entries = buildPlatformRepoManifestEntries();

    expect(entries).toHaveLength(8);
    expect(entries.map((entry) => entry.repoName)).toEqual([
      ".github",
      "platform-workflows",
      "platform-policies",
      "platform-bootstrap",
      "platform-observability",
      "platform-runbooks",
      "rg-template",
      "migration-tracker",
    ]);
  });
});

describe("buildGitHubCustomPropertyDefinitions", () => {
  it("includes the repo mode and apply gating properties", () => {
    const definitions = buildGitHubCustomPropertyDefinitions();

    expect(definitions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ propertyName: "repo_mode" }),
        expect.objectContaining({ propertyName: "apply_enabled", valueType: "true_false" }),
      ]),
    );
  });
});

describe("buildResourceGroupRepoName", () => {
  it("prefixes non-rg resource groups with rg-", () => {
    expect(buildResourceGroupRepoName("agency-a321")).toBe("rg-agency-a321");
  });

  it("does not double-prefix resource groups that already start with rg-", () => {
    expect(buildResourceGroupRepoName("rg-ims")).toBe("rg-ims");
  });
});

describe("classifyResourceGroupRepoMode", () => {
  it("marks failed bundles as disabled", () => {
    expect(
      classifyResourceGroupRepoMode({
        status: "failed",
        manualReviewCount: 1,
        importCommandCount: 0,
      }),
    ).toBe("disabled-failed-export");
  });

  it("marks partial bundles as review required", () => {
    expect(
      classifyResourceGroupRepoMode({
        status: "partial",
        manualReviewCount: 1,
        importCommandCount: 12,
      }),
    ).toBe("partial-review-required");
  });

  it("marks clean exported bundles as runnable", () => {
    expect(
      classifyResourceGroupRepoMode({
        status: "exported",
        manualReviewCount: 0,
        importCommandCount: 5,
      }),
    ).toBe("runnable");
  });
});

describe("classifyResourceGroupMigrationWave", () => {
  it("assigns simple exported bundles to wave-1", () => {
    expect(
      classifyResourceGroupMigrationWave({
        resourceGroup: "agency-a321",
        status: "exported",
        manualReviewCount: 0,
        importCommandCount: 2,
      }),
    ).toBe("wave-1");
  });

  it("assigns heavy exception bundles to wave-3", () => {
    expect(
      classifyResourceGroupMigrationWave({
        resourceGroup: "sharegate",
        status: "partial",
        manualReviewCount: 1,
        importCommandCount: 4877,
      }),
    ).toBe("wave-3");
  });

  it("assigns failed bundles to the disabled lane", () => {
    expect(
      classifyResourceGroupMigrationWave({
        resourceGroup: "m365-archive",
        status: "failed",
        manualReviewCount: 1,
        importCommandCount: 0,
      }),
    ).toBe("disabled");
  });
});

describe("buildResourceGroupRepoManifestEntry", () => {
  it("projects bundle metadata into repo metadata", () => {
    const entry = buildResourceGroupRepoManifestEntry({
      subscriptionId: "sub-1",
      resourceGroup: "engineering",
      location: "eastus",
      directory: "/tmp/engineering",
      status: "partial",
      inventoryCount: 11,
      exportedCount: 9,
      skippedCount: 0,
      manualReviewCount: 2,
      importCommandCount: 9,
      mappingFile: "tofu/aztfexportResourceMapping.json",
      skippedFile: "tofu/aztfexportSkippedResources.txt",
      manifestPath: "/tmp/engineering/export-manifest.json",
      inventoryPath: "/tmp/engineering/inventory.json",
      readmePath: "/tmp/engineering/README.md",
      playbookPath: "/tmp/engineering/playbook.md",
      importScriptPath: "/tmp/engineering/import.sh",
      importCommandsPath: "/tmp/engineering/import-commands.txt",
      stdoutLogPath: "/tmp/engineering/aztfexport.stdout.log",
      stderrLogPath: "/tmp/engineering/aztfexport.stderr.log",
      failureReason: null,
    });

    expect(entry).toEqual(
      expect.objectContaining({
        repoName: "rg-engineering",
        repoMode: "partial-review-required",
        migrationWave: "wave-3",
        applyEnabled: false,
      }),
    );
  });
});
