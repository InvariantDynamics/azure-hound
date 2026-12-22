import { describe, expect, it } from "vitest";
import { mergeCostFacts, parseCostExportCsv, parseCostQueryResponse, rollupCosts } from "../src/cost.js";

const csv = `Date,SubscriptionId,ResourceId,ResourceGroup,ServiceName,MeterCategory,MeterName,BillingCurrency,CostInBillingCurrency,AmortizedCost,ResourceLocation,Tags
2026-02-01,sub1,/subscriptions/sub1/resourceGroups/rg1/providers/Microsoft.Compute/virtualMachines/vm1,rg1,Virtual Machines,Compute,D2s_v5,USD,10.5,11.2,eastus2,env=prod
2026-02-01,sub1,,rg1,Storage,Storage,Hot LRS,USD,4.0,4.0,eastus2,env=prod;team=platform`;

describe("parseCostExportCsv", () => {
  it("maps csv rows to normalized facts", () => {
    const facts = parseCostExportCsv(csv);
    expect(facts).toHaveLength(2);
    expect(facts[0]?.resourceId).toBe(
      "/subscriptions/sub1/resourcegroups/rg1/providers/microsoft.compute/virtualmachines/vm1",
    );
    expect(facts[1]?.resourceId).toBeNull();
    expect(facts[0]?.meterName).toBe("D2s_v5");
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

describe("parseCostQueryResponse", () => {
  it("maps actual cost query rows into facts", () => {
    const facts = parseCostQueryResponse(
      {
        columns: [
          { name: "PreTaxCost" },
          { name: "UsageDate" },
          { name: "ResourceId" },
          { name: "ResourceType" },
          { name: "ResourceGroup" },
          { name: "ServiceName" },
          { name: "MeterCategory" },
          { name: "Meter" },
          { name: "ResourceLocation" },
          { name: "Currency" },
        ],
        rows: [
          [
            12.34,
            20260312,
            "/subscriptions/sub1/resourceGroups/rg1/providers/Microsoft.Compute/virtualMachines/vm1",
            "microsoft.compute/virtualmachines",
            "rg1",
            "Virtual Machines",
            "Compute",
            "D2s_v5",
            "east us 2",
            "USD",
          ],
        ],
      },
      "sub1",
      "ActualCost",
    );

    expect(facts[0]).toEqual({
      date: "2026-03-12",
      subscriptionId: "sub1",
      resourceId: "/subscriptions/sub1/resourcegroups/rg1/providers/microsoft.compute/virtualmachines/vm1",
      resourceType: "microsoft.compute/virtualmachines",
      resourceGroup: "rg1",
      serviceName: "Virtual Machines",
      meterCategory: "Compute",
      meterName: "D2s_v5",
      currency: "USD",
      actualCost: 12.34,
      amortizedCost: 0,
      location: "east us 2",
      tags: {},
    });
  });
});

describe("mergeCostFacts", () => {
  it("combines actual and amortized rows using the same resource key", () => {
    const merged = mergeCostFacts([
      {
        date: "2026-03-12",
        subscriptionId: "sub1",
        resourceId: "/subscriptions/sub1/resourcegroups/rg1/providers/microsoft.compute/virtualmachines/vm1",
        resourceType: "microsoft.compute/virtualmachines",
        resourceGroup: "rg1",
        serviceName: "Virtual Machines",
        meterCategory: "Compute",
        meterName: "D2s_v5",
        currency: "USD",
        actualCost: 12.34,
        amortizedCost: 0,
        location: "east us 2",
        tags: {},
      },
      {
        date: "2026-03-12",
        subscriptionId: "sub1",
        resourceId: "/subscriptions/sub1/resourcegroups/rg1/providers/microsoft.compute/virtualmachines/vm1",
        resourceType: "microsoft.compute/virtualmachines",
        resourceGroup: "rg1",
        serviceName: "Virtual Machines",
        meterCategory: "Compute",
        meterName: "D2s_v5",
        currency: "USD",
        actualCost: 0,
        amortizedCost: 13.01,
        location: "east us 2",
        tags: {},
      },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0]?.actualCost).toBe(12.34);
    expect(merged[0]?.amortizedCost).toBe(13.01);
  });
});
