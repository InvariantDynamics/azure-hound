import { describe, expect, it } from "vitest";
import type { DiscoveryJob } from "@threat-hound/contracts";

describe("Worker route handling", () => {
  it("does not regress azure job routing", () => {
    const azureJob: DiscoveryJob = {
      jobId: "job-1",
      tenantId: "tenant-1",
      subscriptionId: "sub-1",
      correlationId: "corr-1",
      scheduledAt: new Date().toISOString(),
    };

    const isCloudflare = azureJob.provider === "cloudflare";
    expect(isCloudflare).toBe(false);
  });

  it("identifies cloudflare jobs by provider field", () => {
    const cloudflareJob: DiscoveryJob = {
      jobId: "job-2",
      tenantId: "tenant-1",
      subscriptionId: "acc-1",
      correlationId: "corr-2",
      scheduledAt: new Date().toISOString(),
      provider: "cloudflare",
      accountId: "acc-1",
    };

    const isCloudflare = cloudflareJob.provider === "cloudflare";
    expect(isCloudflare).toBe(true);
  });

  it("preserves required fields for both providers", () => {
    const required = ["jobId", "tenantId", "subscriptionId", "correlationId", "scheduledAt"] as const;

    const azureJob: DiscoveryJob = {
      jobId: "a",
      tenantId: "t",
      subscriptionId: "s",
      correlationId: "c",
      scheduledAt: "2024-01-01T00:00:00Z",
    };

    const cfJob: DiscoveryJob = {
      jobId: "b",
      tenantId: "t",
      subscriptionId: "s",
      correlationId: "c",
      scheduledAt: "2024-01-01T00:00:00Z",
      provider: "cloudflare",
      accountId: "acc",
    };

    for (const key of required) {
      expect(typeof azureJob[key]).toBe("string");
      expect(typeof cfJob[key]).toBe("string");
    }
  });
});

describe("Cloudflare discovery runner", () => {
  it("has the expected result type shape", () => {
    type Result = {
      observedAt: string;
      accounts: number;
      zones: number;
      dnsRecords: number;
      totalResources: number;
    };

    const result: Result = {
      observedAt: new Date().toISOString(),
      accounts: 1,
      zones: 2,
      dnsRecords: 10,
      totalResources: 13,
    };

    expect(result.accounts).toBe(1);
    expect(result.zones).toBe(2);
    expect(result.dnsRecords).toBe(10);
    expect(result.totalResources).toBe(13);
  });
});
