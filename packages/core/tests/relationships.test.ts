import { describe, expect, it } from "vitest";
import { buildReferenceEdges, extractArmReferences } from "../src/relationships.js";

describe("extractArmReferences", () => {
  it("finds nested ARM ids in properties", () => {
    const refs = extractArmReferences(
      "/subscriptions/123/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/vm1",
      {
        networkProfile: {
          networkInterfaces: [
            {
              id: "/subscriptions/123/resourceGroups/rg/providers/Microsoft.Network/networkInterfaces/nic-1",
            },
          ],
        },
      },
    );

    expect(refs).toEqual([
      "/subscriptions/123/resourcegroups/rg/providers/microsoft.network/networkinterfaces/nic-1",
    ]);
  });
});

describe("buildReferenceEdges", () => {
  it("marks network edges as CONNECTED_TO", () => {
    const edges = buildReferenceEdges(
      "/subscriptions/123/resourceGroups/rg/providers/Microsoft.Compute/virtualMachines/vm1",
      {
        nic: "/subscriptions/123/resourceGroups/rg/providers/Microsoft.Network/networkInterfaces/nic-1",
      },
    );

    expect(edges[0]?.type).toBe("CONNECTED_TO");
  });
});
