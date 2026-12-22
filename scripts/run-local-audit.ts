import { execFile } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { SubscriptionClient } from "@azure/arm-subscriptions";
import { createAzureCredential, mergeCostFacts, parseCostQueryResponse } from "@threat-hound/core";
import { CostRepository, getPool, JobRepository, SecurityRepository } from "@threat-hound/data";
import { runDiscoveryJob } from "../apps/discovery-worker/src/services/run-discovery.js";
import { collectSecurityAudit } from "../apps/discovery-worker/src/collectors/security.js";
import { writeSecurityRemediationBundle } from "./remediation-bundle.js";
import { loadWorkspaceEnv } from "./load-env.mjs";

loadWorkspaceEnv(import.meta.url);

const execFileAsync = promisify(execFile);
const COST_QUERY_API_VERSION = "2025-03-01";
const COST_QUERY_GROUPS = [
  { type: "Dimension", name: "ResourceId" },
  { type: "Dimension", name: "ResourceType" },
  { type: "Dimension", name: "ResourceGroup" },
  { type: "Dimension", name: "ServiceName" },
  { type: "Dimension", name: "MeterCategory" },
  { type: "Dimension", name: "ResourceLocation" },
] as const;

type AzAccount = {
  environmentName: string;
  id: string;
  isDefault: boolean;
  name: string;
  state: string;
  tenantDefaultDomain?: string;
  tenantDisplayName?: string;
  tenantId: string;
  user?: {
    name?: string;
    type?: string;
  };
};

type SubscriptionSummary = {
  subscriptionId: string;
  subscriptionName: string;
  argResources: number;
  containers: number;
  databases: number;
  keyVaultObjects: number;
  diagnosticSettings: number;
  totalResources: number;
  observedAt: string;
  costRows: number;
  actualCost: number;
  amortizedCost: number;
  costStartDate: string;
  costEndDate: string;
  securityFindings: number;
  highOrCriticalFindings: number;
  activeAlerts: number;
  secureScorePercent: number | null;
};

type CostQueryResult = {
  properties: {
    columns: Array<{ name: string }>;
    rows: unknown[][];
    nextLink?: string | null;
  };
};

async function resolveCurrentAccount(): Promise<AzAccount> {
  if (isServicePrincipalConfigured()) {
    const tenantId = process.env.AZURE_TENANT_ID!;
    return {
      environmentName: "AzureCloud",
      id: "",
      isDefault: true,
      name: tenantId,
      state: "Enabled",
      tenantId,
      tenantDisplayName: tenantId,
    };
  }

  return azJson<AzAccount>(["account", "show", "--output", "json"]);
}

async function main(): Promise<void> {
  const pool = getPool();

  try {
    const currentAccount = await resolveCurrentAccount();
    const subscriptions = await loadTargetSubscriptions(currentAccount.tenantId);

    if (subscriptions.length === 0) {
      throw new Error(`No enabled subscriptions found for tenant ${currentAccount.tenantId}`);
    }

    await ensureTenantBootstrap(pool, currentAccount, subscriptions);

    const costDays = Math.max(Number(process.env.THREAT_HOUND_AZURE_COST_DAYS ?? 30), 1);
    const costEndDate = isoDate(0);
    const costStartDate = isoDate(costDays - 1);
    const armToken = await getManagementToken();

    const summaries: SubscriptionSummary[] = [];
    for (const subscription of subscriptions) {
      const discoveryJobId = randomUUID();
      const correlationId = randomUUID();
      const scheduledAt = new Date().toISOString();

      await JobRepository.createJob(pool, {
        id: discoveryJobId,
        type: "discovery",
        status: "queued",
        tenantId: currentAccount.tenantId.toLowerCase(),
        subscriptionId: subscription.id.toLowerCase(),
        correlationId,
        scheduledAt,
      });

      const discovery = await runDiscoveryJob({
        jobId: discoveryJobId,
        tenantId: currentAccount.tenantId.toLowerCase(),
        subscriptionId: subscription.id.toLowerCase(),
        correlationId,
        scheduledAt,
      });

      const cost = await runLocalCostImport({
        pool,
        tenantId: currentAccount.tenantId.toLowerCase(),
        subscriptionId: subscription.id.toLowerCase(),
        correlationId,
        scheduledAt,
        armToken,
        startDate: costStartDate,
        endDate: costEndDate,
      });
      const security = await runLocalSecurityImport({
        pool,
        tenantId: currentAccount.tenantId.toLowerCase(),
        subscriptionId: subscription.id.toLowerCase(),
        correlationId,
        scheduledAt,
      });

      summaries.push({
        subscriptionId: subscription.id.toLowerCase(),
        subscriptionName: subscription.name,
        ...discovery,
        ...cost,
        ...security,
      });
    }

    const report = await buildAuditReport(pool, currentAccount, summaries);
    const outputDir = path.resolve(process.cwd(), "audit-output");
    const timestamp = new Date().toISOString().replace(/[:]/g, "-");
    await mkdir(outputDir, { recursive: true });

    const markdownPath = path.join(outputDir, `inventory-audit-${timestamp}.md`);
    const jsonPath = path.join(outputDir, `inventory-audit-${timestamp}.json`);

    const remediationRows = await SecurityRepository.listSecurityFindings(pool, { limit: 5_000 });
    const remediationBundle = await writeSecurityRemediationBundle(
      remediationRows.map((row) => ({
        id: row.id,
        subscriptionId: row.subscription_id,
        resourceId: row.resource_id,
        resourceGroup: row.resource_group,
        resourceName: row.resource_name,
        category: row.category,
        source: row.source,
        severity: row.severity,
        status: row.status,
        title: row.title,
        description: row.description,
        recommendation: row.recommendation,
        metadata: row.metadata ?? {},
        observedAt: row.observed_at?.toISOString() ?? new Date().toISOString(),
      })),
      {
        outputRoot: outputDir,
        tenantName: currentAccount.tenantDisplayName ?? currentAccount.tenantId,
        timestamp,
      },
    );

    await writeFile(markdownPath, report.markdown, "utf-8");
    await writeFile(jsonPath, JSON.stringify(report.json, null, 2), "utf-8");

    console.log("");
    console.log(`Audit complete for tenant ${currentAccount.tenantDisplayName ?? currentAccount.tenantId}`);
    console.log(`Subscriptions scanned: ${summaries.length}`);
    console.log(`Total resources persisted: ${report.json.totalResources}`);
    console.log(`Resource groups persisted: ${report.json.resourceGroups}`);
    console.log(`Diagnostic settings collected: ${report.json.diagnosticSettingsResources}`);
    console.log(`Tagged resources: ${report.json.taggedResources}/${report.json.totalResources}`);
    console.log(`Cost rows persisted: ${report.json.costRows}`);
    console.log(`Actual cost total: ${report.json.actualCostTotal.toFixed(2)} ${report.json.currency}`);
    console.log(`Amortized cost total: ${report.json.amortizedCostTotal.toFixed(2)} ${report.json.currency}`);
    console.log(`Security findings persisted: ${report.json.securityFindings}`);
    console.log(`High/Critical findings: ${report.json.highOrCriticalFindings}`);
    console.log(`Active alerts: ${report.json.activeAlerts}`);
    console.log(`Markdown report: ${markdownPath}`);
    console.log(`JSON report: ${jsonPath}`);
    console.log(`Remediation bundle: ${remediationBundle.directory}`);
    console.log(`Remediation CSV: ${remediationBundle.csvPath}`);
    console.log(`Playbook directory: ${remediationBundle.playbookDirectory}`);
  } finally {
    await pool.end();
  }
}

async function azJson<T>(args: string[]): Promise<T> {
  const { stdout } = await execFileAsync("az", args, {
    cwd: process.cwd(),
    maxBuffer: 25 * 1024 * 1024,
  });
  return JSON.parse(stdout) as T;
}

function isServicePrincipalConfigured(): boolean {
  return Boolean(
    process.env.AZURE_CLIENT_ID &&
      process.env.AZURE_CLIENT_SECRET &&
      process.env.AZURE_TENANT_ID,
  );
}

async function loadTargetSubscriptions(tenantId: string): Promise<Array<{ id: string; name: string; state: string }>> {
  const requested = process.env.THREAT_HOUND_AZURE_SUBSCRIPTIONS
    ?.split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  if (isServicePrincipalConfigured()) {
    const credential = createAzureCredential();
    const client = new SubscriptionClient(credential);
    const subscriptions: Array<{ id: string; name: string; state: string }> = [];
    const subscriptionIterator = (client as any).subscriptions?.list?.() ?? (client as any).subscription?.list?.();
    if (!subscriptionIterator) {
      throw new Error("Subscription client does not expose list iterator");
    }

    for await (const subscription of subscriptionIterator) {
      if (subscription.subscriptionId && subscription.state?.toLowerCase() === "enabled") {
        if (!requested || requested.includes(subscription.subscriptionId.toLowerCase())) {
          subscriptions.push({
            id: subscription.subscriptionId,
            name: subscription.displayName ?? subscription.subscriptionId,
            state: subscription.state,
          });
        }
      }
    }
    return subscriptions;
  }

  const accounts = await azJson<AzAccount[]>(["account", "list", "--all", "--output", "json"]);
  return accounts
    .filter((account) => account.tenantId.toLowerCase() === tenantId.toLowerCase())
    .filter((account) => account.state.toLowerCase() === "enabled")
    .filter((account) => !requested || requested.includes(account.id.toLowerCase()))
    .map((account) => ({
      id: account.id,
      name: account.name,
      state: account.state,
    }));
}

async function ensureTenantBootstrap(
  pool: ReturnType<typeof getPool>,
  currentAccount: AzAccount,
  subscriptions: Array<{ id: string; name: string; state: string }>,
): Promise<void> {
  await pool.query(
    `
      INSERT INTO tenants (id, name)
      VALUES ($1, $2)
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name
    `,
    [
      currentAccount.tenantId.toLowerCase(),
      currentAccount.tenantDisplayName ?? currentAccount.tenantDefaultDomain ?? currentAccount.tenantId,
    ],
  );

  for (const subscription of subscriptions) {
    await pool.query(
      `
        INSERT INTO subscriptions (id, tenant_id, display_name, state, updated_at)
        VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (id) DO UPDATE SET
          tenant_id = EXCLUDED.tenant_id,
          display_name = EXCLUDED.display_name,
          state = EXCLUDED.state,
          updated_at = NOW()
      `,
      [
        subscription.id.toLowerCase(),
        currentAccount.tenantId.toLowerCase(),
        subscription.name,
        subscription.state,
      ],
    );
  }
}

async function getManagementToken(): Promise<string> {
  if (isServicePrincipalConfigured()) {
    const credential = createAzureCredential();
    const token = await credential.getToken("https://management.azure.com/.default");
    if (!token?.token) {
      throw new Error("Unable to acquire Azure Resource Manager access token from service principal");
    }
    return token.token;
  }

  const token = await azJson<{ accessToken: string }>([
    "account",
    "get-access-token",
    "--resource",
    "https://management.azure.com/",
    "--output",
    "json",
  ]);

  if (!token.accessToken) {
    throw new Error("Unable to acquire Azure Resource Manager access token from Azure CLI");
  }

  return token.accessToken;
}

async function runLocalCostImport(params: {
  pool: ReturnType<typeof getPool>;
  tenantId: string;
  subscriptionId: string;
  correlationId: string;
  scheduledAt: string;
  armToken: string;
  startDate: string;
  endDate: string;
}): Promise<{
  costRows: number;
  actualCost: number;
  amortizedCost: number;
  costStartDate: string;
  costEndDate: string;
}> {
  const jobId = randomUUID();
  const startTime = new Date().toISOString();

  await JobRepository.createJob(params.pool, {
    id: jobId,
    type: "cost",
    status: "queued",
    tenantId: params.tenantId,
    subscriptionId: params.subscriptionId,
    correlationId: params.correlationId,
    scheduledAt: params.scheduledAt,
  });

  await JobRepository.updateJobStatus(params.pool, jobId, "running");
  await JobRepository.recordJobAttempt(params.pool, {
    jobId,
    attemptNumber: 1,
    status: "running",
    startedAt: startTime,
    message: `cost import ${params.startDate}..${params.endDate}`,
  });

  try {
    const actualFacts = await fetchSubscriptionCostFacts(
      params.subscriptionId,
      params.armToken,
      params.startDate,
      params.endDate,
      "ActualCost",
    );
    await sleep(1_500);
    const amortizedFacts = await fetchSubscriptionCostFacts(
      params.subscriptionId,
      params.armToken,
      params.startDate,
      params.endDate,
      "AmortizedCost",
    );

    const facts = mergeCostFacts([...actualFacts, ...amortizedFacts]);

    for (const fact of facts) {
      await CostRepository.upsertCostFact(params.pool, fact);
    }

    await replaceCostRollups(params.pool, facts);

    const actualCost = facts.reduce((sum, fact) => sum + fact.actualCost, 0);
    const amortizedCost = facts.reduce((sum, fact) => sum + fact.amortizedCost, 0);

    await JobRepository.updateJobStatus(params.pool, jobId, "succeeded");
    await JobRepository.recordJobAttempt(params.pool, {
      jobId,
      attemptNumber: 1,
      status: "succeeded",
      startedAt: startTime,
      finishedAt: new Date().toISOString(),
      message: `ingested ${facts.length} cost rows`,
    });

    return {
      costRows: facts.length,
      actualCost,
      amortizedCost,
      costStartDate: params.startDate,
      costEndDate: params.endDate,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";

    await JobRepository.updateJobStatus(params.pool, jobId, "failed", message);
    await JobRepository.recordJobAttempt(params.pool, {
      jobId,
      attemptNumber: 1,
      status: "failed",
      startedAt: startTime,
      finishedAt: new Date().toISOString(),
      message,
    });

    throw error;
  }
}

async function runLocalSecurityImport(params: {
  pool: ReturnType<typeof getPool>;
  tenantId: string;
  subscriptionId: string;
  correlationId: string;
  scheduledAt: string;
}): Promise<{
  securityFindings: number;
  highOrCriticalFindings: number;
  activeAlerts: number;
  secureScorePercent: number | null;
}> {
  const jobId = randomUUID();
  const startTime = new Date().toISOString();

  await JobRepository.createJob(params.pool, {
    id: jobId,
    type: "security",
    status: "queued",
    tenantId: params.tenantId,
    subscriptionId: params.subscriptionId,
    correlationId: params.correlationId,
    scheduledAt: params.scheduledAt,
  });

  await JobRepository.updateJobStatus(params.pool, jobId, "running");
  await JobRepository.recordJobAttempt(params.pool, {
    jobId,
    attemptNumber: 1,
    status: "running",
    startedAt: startTime,
    message: "security audit started",
  });

  try {
    const observedAt = new Date().toISOString();
    const { scores, findings } = await collectSecurityAudit(params.subscriptionId, observedAt);

    await SecurityRepository.clearSecuritySnapshot(params.pool, params.subscriptionId);
    for (const score of scores) {
      await SecurityRepository.upsertSecurityScore(params.pool, score);
    }
    for (const finding of findings) {
      await SecurityRepository.upsertSecurityFinding(params.pool, finding);
    }

    const highOrCriticalFindings = findings.filter(
      (finding) => finding.severity === "Critical" || finding.severity === "High",
    ).length;
    const activeAlerts = findings.filter((finding) => finding.category === "Alert").length;
    const secureScorePercent = scores[0]?.percentage ?? null;

    await JobRepository.updateJobStatus(params.pool, jobId, "succeeded");
    await JobRepository.recordJobAttempt(params.pool, {
      jobId,
      attemptNumber: 1,
      status: "succeeded",
      startedAt: startTime,
      finishedAt: new Date().toISOString(),
      message: `persisted ${findings.length} security findings`,
    });

    return {
      securityFindings: findings.length,
      highOrCriticalFindings,
      activeAlerts,
      secureScorePercent,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";

    await JobRepository.updateJobStatus(params.pool, jobId, "failed", message);
    await JobRepository.recordJobAttempt(params.pool, {
      jobId,
      attemptNumber: 1,
      status: "failed",
      startedAt: startTime,
      finishedAt: new Date().toISOString(),
      message,
    });

    throw error;
  }
}

async function fetchSubscriptionCostFacts(
  subscriptionId: string,
  armToken: string,
  startDate: string,
  endDate: string,
  metric: "ActualCost" | "AmortizedCost",
) {
  const url = `https://management.azure.com/subscriptions/${subscriptionId}/providers/Microsoft.CostManagement/query?api-version=${COST_QUERY_API_VERSION}`;
  const body = {
    type: metric,
    timeframe: "Custom",
    timePeriod: {
      from: `${startDate}T00:00:00Z`,
      to: `${endDate}T23:59:59Z`,
    },
    dataset: {
      granularity: "Daily",
      aggregation: {
        totalCost: {
          name: "PreTaxCost",
          function: "Sum",
        },
      },
      grouping: COST_QUERY_GROUPS,
    },
  };

  const firstPage = await postJsonWithRetry<CostQueryResult>(url, body, armToken);
  const columns = firstPage.properties.columns;
  const rows = [...firstPage.properties.rows];
  let nextLink = firstPage.properties.nextLink ?? null;

  while (nextLink) {
    const nextPage = await postJsonWithRetry<CostQueryResult>(nextLink, body, armToken);
    rows.push(...nextPage.properties.rows);
    nextLink = nextPage.properties.nextLink ?? null;
  }

  return parseCostQueryResponse(
    {
      columns,
      rows,
    },
    subscriptionId,
    metric,
  );
}

async function postJsonWithRetry<T>(
  url: string,
  body: Record<string, unknown>,
  armToken: string,
  attempt = 1,
): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${armToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (response.ok) {
    return (await response.json()) as T;
  }

  if ((response.status === 429 || response.status >= 500) && attempt < 9) {
    const retryAfterSeconds = Number(response.headers.get("retry-after") ?? 0);
    const retryAfterMs = Number(response.headers.get("retry-after-ms") ?? 0);
    const headerDelayMs =
      retryAfterMs > 0
        ? retryAfterMs
        : retryAfterSeconds > 0
          ? retryAfterSeconds * 1000
          : 0;
    const backoffMs = Math.min(
      response.status === 429 ? 5_000 * 2 ** (attempt - 1) : 2_000 * 2 ** (attempt - 1),
      90_000,
    );
    const jitterMs = Math.floor(Math.random() * 1_000);
    const waitMs = Math.max(headerDelayMs, backoffMs) + jitterMs;
    await sleep(waitMs);
    return postJsonWithRetry(url, body, armToken, attempt + 1);
  }

  const errorText = await response.text();
  throw new Error(`Azure cost query failed (${response.status}): ${errorText}`);
}

async function replaceCostRollups(
  pool: ReturnType<typeof getPool>,
  facts: Awaited<ReturnType<typeof fetchSubscriptionCostFacts>>,
): Promise<void> {
  const rollupGroups = ["subscription", "resourceGroup", "service", "region"] as const;

  for (const groupBy of rollupGroups) {
    const byDate = new Map<string, Map<string, { currency: string; actualCost: number; amortizedCost: number }>>();

    for (const fact of facts) {
      const groupValue =
        groupBy === "subscription"
          ? fact.subscriptionId
          : groupBy === "resourceGroup"
            ? fact.resourceGroup ?? "unattributed"
            : groupBy === "service"
              ? fact.serviceName
              : fact.location ?? "global";

      const dateBucket = byDate.get(fact.date) ?? new Map<string, { currency: string; actualCost: number; amortizedCost: number }>();
      const key = `${groupValue}|${fact.currency}`;
      const current = dateBucket.get(key) ?? { currency: fact.currency, actualCost: 0, amortizedCost: 0 };
      current.actualCost += fact.actualCost;
      current.amortizedCost += fact.amortizedCost;
      dateBucket.set(key, current);
      byDate.set(fact.date, dateBucket);
    }

    for (const [date, rows] of byDate.entries()) {
      await CostRepository.replaceDailyRollup(
        pool,
        date,
        groupBy,
        [...rows.entries()].map(([key, value]) => ({
          groupValue: key.split("|")[0],
          currency: value.currency,
          actualCost: value.actualCost,
          amortizedCost: value.amortizedCost,
        })),
      );
    }
  }
}

async function buildAuditReport(
  pool: ReturnType<typeof getPool>,
  currentAccount: AzAccount,
  summaries: SubscriptionSummary[],
): Promise<{
  markdown: string;
  json: {
    tenantId: string;
    tenantName: string;
    scannedAt: string;
    totalResources: number;
    resourceGroups: number;
    diagnosticSettingsResources: number;
    taggedResources: number;
    untaggedResources: number;
    costRows: number;
    currency: string;
    actualCostTotal: number;
    amortizedCostTotal: number;
    securityFindings: number;
    highOrCriticalFindings: number;
    activeAlerts: number;
    secureScorePercent: number | null;
    subscriptions: SubscriptionSummary[];
    topResourceTypes: Array<{ type: string; count: number }>;
    topLocations: Array<{ location: string; count: number }>;
  };
}> {
  const [
    totalResourcesResult,
    resourceGroupsResult,
    diagnosticSettingsResult,
    taggedResourcesResult,
    costRowsResult,
    costTotalsResult,
    securityFindingsResult,
    securitySeverityResult,
    activeAlertsResult,
    secureScoreResult,
    topTypesResult,
    topLocationsResult,
  ] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS count FROM resources WHERE is_deleted = FALSE`),
    pool.query(`SELECT COUNT(*)::int AS count FROM resource_groups`),
    pool.query(`SELECT COUNT(*)::int AS count FROM resources WHERE is_deleted = FALSE AND type = 'microsoft.insights/diagnosticsettings'`),
    pool.query(`
      SELECT COUNT(*)::int AS count
      FROM resources
      WHERE is_deleted = FALSE AND jsonb_typeof(tags) = 'object' AND tags <> '{}'::jsonb
    `),
    pool.query(`SELECT COUNT(*)::int AS count FROM cost_facts_daily`),
    pool.query(`
      SELECT
        COALESCE(MAX(currency), 'USD') AS currency,
        COALESCE(SUM(actual_cost), 0)::float8 AS actual_cost,
        COALESCE(SUM(amortized_cost), 0)::float8 AS amortized_cost
      FROM cost_facts_daily
    `),
    pool.query(`SELECT COUNT(*)::int AS count FROM security_findings`),
    pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE severity IN ('Critical', 'High'))::int AS high_or_critical_count
      FROM security_findings
    `),
    pool.query(`SELECT COUNT(*)::int AS count FROM security_findings WHERE category = 'Alert'`),
    pool.query(`SELECT MAX(percentage)::float8 AS percentage FROM security_scores`),
    pool.query(`
      SELECT type, COUNT(*)::int AS count
      FROM resources
      WHERE is_deleted = FALSE
      GROUP BY type
      ORDER BY count DESC, type ASC
      LIMIT 20
    `),
    pool.query(`
      SELECT location, COUNT(*)::int AS count
      FROM resources
      WHERE is_deleted = FALSE
      GROUP BY location
      ORDER BY count DESC, location ASC
      LIMIT 20
    `),
  ]);

  const totalResources = Number(totalResourcesResult.rows[0]?.count ?? 0);
  const resourceGroups = Number(resourceGroupsResult.rows[0]?.count ?? 0);
  const diagnosticSettingsResources = Number(diagnosticSettingsResult.rows[0]?.count ?? 0);
  const taggedResources = Number(taggedResourcesResult.rows[0]?.count ?? 0);
  const costRows = Number(costRowsResult.rows[0]?.count ?? 0);
  const currency = String(costTotalsResult.rows[0]?.currency ?? "USD");
  const actualCostTotal = Number(costTotalsResult.rows[0]?.actual_cost ?? 0);
  const amortizedCostTotal = Number(costTotalsResult.rows[0]?.amortized_cost ?? 0);
  const securityFindings = Number(securityFindingsResult.rows[0]?.count ?? 0);
  const highOrCriticalFindings = Number(securitySeverityResult.rows[0]?.high_or_critical_count ?? 0);
  const activeAlerts = Number(activeAlertsResult.rows[0]?.count ?? 0);
  const secureScorePercent =
    secureScoreResult.rows[0]?.percentage == null ? null : Number(secureScoreResult.rows[0]?.percentage);
  const untaggedResources = Math.max(totalResources - taggedResources, 0);
  const topResourceTypes = topTypesResult.rows.map((row) => ({
    type: String(row.type),
    count: Number(row.count),
  }));
  const topLocations = topLocationsResult.rows.map((row) => ({
    location: String(row.location),
    count: Number(row.count),
  }));
  const scannedAt = new Date().toISOString();

  const markdown = [
    "# Threat Hound Azure Audit",
    "",
    `- Tenant: ${currentAccount.tenantDisplayName ?? currentAccount.tenantId}`,
    `- Tenant ID: ${currentAccount.tenantId}`,
    `- Scanned at: ${scannedAt}`,
    `- Signed in as: ${currentAccount.user?.name ?? "unknown"}`,
    `- Subscriptions scanned: ${summaries.length}`,
    `- Total resources: ${totalResources}`,
    `- Resource groups: ${resourceGroups}`,
    `- Diagnostic settings collected: ${diagnosticSettingsResources}`,
    `- Tagged resources: ${taggedResources}`,
    `- Untagged resources: ${untaggedResources}`,
    `- Cost rows: ${costRows}`,
    `- Actual cost total: ${actualCostTotal.toFixed(2)} ${currency}`,
    `- Amortized cost total: ${amortizedCostTotal.toFixed(2)} ${currency}`,
    `- Security findings: ${securityFindings}`,
    `- High/Critical findings: ${highOrCriticalFindings}`,
    `- Active alerts: ${activeAlerts}`,
    `- Secure score: ${secureScorePercent == null ? "n/a" : `${secureScorePercent.toFixed(2)}%`}`,
    "",
    "## Per Subscription",
    "",
    "| Subscription | ID | Total | ARG | Containers | SQL DBs | Key Vault Objects | Diagnostic Settings | Cost Rows | Actual | Amortized | Findings | High/Critical | Alerts | Secure Score | Cost Range |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ...summaries.map((summary) =>
      `| ${summary.subscriptionName} | ${summary.subscriptionId} | ${summary.totalResources} | ${summary.argResources} | ${summary.containers} | ${summary.databases} | ${summary.keyVaultObjects} | ${summary.diagnosticSettings} | ${summary.costRows} | ${summary.actualCost.toFixed(2)} | ${summary.amortizedCost.toFixed(2)} | ${summary.securityFindings} | ${summary.highOrCriticalFindings} | ${summary.activeAlerts} | ${summary.secureScorePercent == null ? "n/a" : `${summary.secureScorePercent.toFixed(2)}%`} | ${summary.costStartDate}..${summary.costEndDate} |`,
    ),
    "",
    "## Top Resource Types",
    "",
    "| Type | Count |",
    "| --- | ---: |",
    ...topResourceTypes.map((row) => `| ${row.type} | ${row.count} |`),
    "",
    "## Top Locations",
    "",
    "| Location | Count |",
    "| --- | ---: |",
    ...topLocations.map((row) => `| ${row.location} | ${row.count} |`),
    "",
    "## Notes",
    "",
    "- Inventory is persisted in PostgreSQL with resource, resource group, tag, and snapshot history for local analysis.",
    "- Cost data was imported directly from Azure Cost Management Query for the last configured date window.",
    "- Security data combines Defender for Cloud findings with internet exposure and weak configuration checks from Azure Resource Graph.",
  ].join("\n");

  return {
    markdown,
    json: {
      tenantId: currentAccount.tenantId,
      tenantName: currentAccount.tenantDisplayName ?? currentAccount.tenantId,
      scannedAt,
      totalResources,
      resourceGroups,
      diagnosticSettingsResources,
      taggedResources,
      untaggedResources,
      costRows,
      currency,
      actualCostTotal,
      amortizedCostTotal,
      securityFindings,
      highOrCriticalFindings,
      activeAlerts,
      secureScorePercent,
      subscriptions: summaries,
      topResourceTypes,
      topLocations,
    },
  };
}

function isoDate(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
