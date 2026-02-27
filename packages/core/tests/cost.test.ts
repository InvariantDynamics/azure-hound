import { describe, expect, it } from "vitest";
import { parseCostExportCsv, rollupCosts } from "../src/cost.js";

const csv = `Date,SubscriptionId,ResourceId,ResourceGroup,ServiceName,MeterCategory,BillingCurrency,CostInBillingCurrency,AmortizedCost,ResourceLocation,Tags
2026-02-01,sub1,/subscriptions/sub1/resourceGroups/rg1/providers/Microsoft.Compute/virtualMachines/vm1,rg1,Virtual Machines,Compute,USD,10.5,11.2,eastus2,env=prod
2026-02-01,sub1,,rg1,Storage,Storage,USD,4.0,4.0,eastus2,env=prod;team=platform`;

describe("parseCostExportCsv", () => {
  it("maps csv rows to normalized facts", () => {
    const facts = parseCostExportCsv(csv);
    expect(facts).toHaveLength(2);
    expect(facts[0]?.resourceId).toBe(
      "/subscriptions/sub1/resourcegroups/rg1/providers/microsoft.compute/virtualmachines/vm1",
    );
    expect(facts[1]?.resourceId).toBeNull();
  });
});

describe("rollupCosts", () => {
  it("aggregates by subscription", () => {
    const facts = parseCostExportCsv(csv);
    const rollup = rollupCosts(facts, "subscription");

    expect(rollup.get("sub1")).toEqual({
      actual: 14.5,
      amortized: 15.2,
    });
  });
});
