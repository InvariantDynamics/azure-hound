import { describe, expect, it } from "vitest";
import { normalizeArmId, parseArmId } from "../src/arm.js";

describe("normalizeArmId", () => {
  it("normalizes case and leading slash", () => {
    expect(
      normalizeArmId(
        "subscriptions/ABC/resourceGroups/RG/providers/Microsoft.Compute/virtualMachines/myVm",
      ),
    ).toBe("/subscriptions/abc/resourcegroups/rg/providers/microsoft.compute/virtualmachines/myvm");
  });
});

describe("parseArmId", () => {
  it("extracts common arm segments", () => {
    const parsed = parseArmId(
      "/subscriptions/123/resourceGroups/prod/providers/Microsoft.Storage/storageAccounts/st1",
    );

    expect(parsed).toEqual({
      subscriptionId: "123",
      resourceGroup: "prod",
      providerNamespace: "microsoft.storage",
      resourceType: "storageaccounts",
      resourceName: "st1",
    });
  });
});
