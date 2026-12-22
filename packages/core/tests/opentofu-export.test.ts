import { describe, expect, it } from "vitest";
import {
  buildResourceGroupBundleName,
  buildTofuImportCommands,
  parseAztfexportResourceMapping,
  renderOpenTofuBootstrapFile,
  renderResourceGroupExportReadme,
  renderResourceGroupImportPlaybook,
  slugifyFileSegment,
} from "../src/opentofu-export.js";

describe("slugifyFileSegment", () => {
  it("normalizes mixed-case names into stable file segments", () => {
    expect(slugifyFileSegment("Prod RG / Primary")).toBe("prod-rg-primary");
  });
});

describe("buildResourceGroupBundleName", () => {
  it("combines subscription and resource group slugs", () => {
    expect(buildResourceGroupBundleName("D618570F-5B0D-48AA-9671-CFE5926AFCDD", "Prod RG")).toBe(
      "d618570f-5b0d-48aa-9671-cfe5926afcdd-prod-rg",
    );
  });
});

describe("parseAztfexportResourceMapping", () => {
  it("parses array-based mapping files and normalizes ARM ids", () => {
    const parsed = parseAztfexportResourceMapping([
      {
        resourceId: "/subscriptions/ABC/resourceGroups/Prod/providers/Microsoft.Storage/storageAccounts/sa1",
        resourceType: "azurerm_storage_account",
        resourceName: "sa1",
      },
    ]);

    expect(parsed).toEqual([
      expect.objectContaining({
        resourceId: "/subscriptions/abc/resourcegroups/prod/providers/microsoft.storage/storageaccounts/sa1",
        tfResourceType: "azurerm_storage_account",
        tfResourceName: "sa1",
        tfResourceAddress: "azurerm_storage_account.sa1",
      }),
    ]);
  });

  it("parses object-wrapped mappings with explicit resource addresses", () => {
    const parsed = parseAztfexportResourceMapping({
      resources: [
        {
          azureResourceId: "/subscriptions/123/resourceGroups/prod/providers/Microsoft.Network/virtualNetworks/vnet1",
          terraformResourceAddress: "module.network.azurerm_virtual_network.vnet1",
        },
      ],
    });

    expect(parsed).toEqual([
      expect.objectContaining({
        resourceId: "/subscriptions/123/resourcegroups/prod/providers/microsoft.network/virtualnetworks/vnet1",
        tfResourceType: "azurerm_virtual_network",
        tfResourceName: "vnet1",
        tfResourceAddress: "module.network.azurerm_virtual_network.vnet1",
      }),
    ]);
  });
});

describe("buildTofuImportCommands", () => {
  it("renders deterministic tofu import commands", () => {
    const commands = buildTofuImportCommands([
      {
        resourceId: "/subscriptions/123/resourcegroups/prod/providers/microsoft.storage/storageaccounts/sa1",
        tfResourceType: "azurerm_storage_account",
        tfResourceName: "sa1",
        tfResourceAddress: "azurerm_storage_account.sa1",
        raw: {},
      },
      {
        resourceId: "/subscriptions/123/resourcegroups/prod/providers/microsoft.resources/resourcegroups/prod",
        tfResourceType: "azurerm_resource_group",
        tfResourceName: "prod",
        tfResourceAddress: "azurerm_resource_group.prod",
        raw: {},
      },
    ]);

    expect(commands).toEqual([
      "tofu import 'azurerm_resource_group.prod' '/subscriptions/123/resourcegroups/prod/providers/microsoft.resources/resourcegroups/prod'",
      "tofu import 'azurerm_storage_account.sa1' '/subscriptions/123/resourcegroups/prod/providers/microsoft.storage/storageaccounts/sa1'",
    ]);
  });
});

describe("renderOpenTofuBootstrapFile", () => {
  it("includes minimal azurerm bootstrap configuration", () => {
    const rendered = renderOpenTofuBootstrapFile();

    expect(rendered).toContain('source = "hashicorp/azurerm"');
    expect(rendered).toContain('provider "azurerm"');
  });
});

describe("renderResourceGroupExportReadme", () => {
  it("renders status and artifact references for partial exports", () => {
    const rendered = renderResourceGroupExportReadme({
      subscriptionId: "sub-1",
      resourceGroup: "prod-rg",
      location: "centralus",
      generatedAt: "2026-03-18T00:00:00.000Z",
      status: "partial",
      inventoryCount: 12,
      exportedCount: 10,
      skippedCount: 1,
      manualReviewCount: 1,
      tofuDirectory: "tofu",
      inventoryPath: "inventory.json",
      manifestPath: "export-manifest.json",
      importScriptPath: "import.sh",
      importCommandsPath: "import-commands.txt",
      mappingPath: "tofu/aztfexportResourceMapping.json",
      skippedPath: "tofu/aztfexportSkippedResources.txt",
      stdoutLogPath: "aztfexport.stdout.log",
      stderrLogPath: "aztfexport.stderr.log",
      failureReason: null,
    });

    expect(rendered).toContain("- Status: partial");
    expect(rendered).toContain("Azure Export for Terraform requires a `terraform` binary");
    expect(rendered).toContain("manual-review resources");
  });
});

describe("renderResourceGroupImportPlaybook", () => {
  it("renders the expected import sequence", () => {
    const rendered = renderResourceGroupImportPlaybook({
      subscriptionId: "sub-1",
      resourceGroup: "prod-rg",
      generatedAt: "2026-03-18T00:00:00.000Z",
      importCommandCount: 14,
      status: "exported",
      tofuDirectory: "tofu",
      importScriptPath: "import.sh",
      importCommandsPath: "import-commands.txt",
      skippedCount: 0,
      manualReviewCount: 0,
    });

    expect(rendered).toContain("run `tofu init`");
    expect(rendered).toContain("Run `tofu state list`");
    expect(rendered).toContain("Export status: exported");
  });
});
