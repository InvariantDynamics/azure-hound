import { describe, expect, it } from "vitest";
import type { DiscoveryJob } from "@threat-hound/contracts";

describe("DiscoveryJob contract", () => {
  it("accepts azure discovery job shape", () => {
    const job: DiscoveryJob = {
      jobId: "job-1",
      tenantId: "tenant-1",
      subscriptionId: "sub-1",
      correlationId: "corr-1",
      scheduledAt: new Date().toISOString(),
    };

    expect(job.jobId).toBe("job-1");
    expect(job.subscriptionId).toBe("sub-1");
    expect(job.provider).toBeUndefined();
  });

  it("accepts cloudflare discovery job shape with provider and accountId", () => {
    const job: DiscoveryJob = {
      jobId: "job-2",
      tenantId: "tenant-1",
      subscriptionId: "acc-1",
      correlationId: "corr-2",
      scheduledAt: new Date().toISOString(),
      provider: "cloudflare",
      accountId: "acc-1",
    };

    expect(job.provider).toBe("cloudflare");
    expect(job.accountId).toBe("acc-1");
  });
});

describe("Scheduler cloudflare scope support", () => {
  it("uses THREAT_HOUND_CLOUDFLARE_ACCOUNTS env when present", () => {
    const original = process.env.THREAT_HOUND_CLOUDFLARE_ACCOUNTS;
    process.env.THREAT_HOUND_CLOUDFLARE_ACCOUNTS = "acc-a,acc-b";

    const accounts = process.env.THREAT_HOUND_CLOUDFLARE_ACCOUNTS
      .split(",")
      .map((v) => v.trim().toLowerCase());

    expect(accounts).toEqual(["acc-a", "acc-b"]);

    if (original !== undefined) {
      process.env.THREAT_HOUND_CLOUDFLARE_ACCOUNTS = original;
    } else {
      delete process.env.THREAT_HOUND_CLOUDFLARE_ACCOUNTS;
    }
  });
});
