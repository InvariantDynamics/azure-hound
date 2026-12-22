import { v4 as uuidv4 } from "uuid";
import type { FastifyRequest } from "fastify";
import type { Pool } from "pg";
import {
  AssessmentRepository,
  AuditRepository,
  CostRepository,
  JobRepository,
  ResourceRepository,
  SecurityRepository,
} from "@threat-hound/data";
import type { JobStatus, SecurityFinding } from "@threat-hound/contracts";
import type { RiskAssessment } from "@threat-hound/core";
import { buildRiskAssessment, buildSecurityRemediationItem, buildSreOverview } from "@threat-hound/core";
import type { Redis as RedisClient } from "ioredis";
import { requireRole } from "../auth.js";
import type { AssessmentNarrativeService } from "../services/assessment-llm.js";
import type { QueuePublisher } from "../services/queue.js";

export type ApiContext = {
  request: FastifyRequest;
  pool: Pool;
  redis: RedisClient;
  queue: QueuePublisher;
  tenantId: string;
  assessmentNarrative: AssessmentNarrativeService;
};

type ResourceFilter = {
  subscriptionId?: string;
  resourceGroup?: string;
  resourceType?: string;
  location?: string;
  tagKey?: string;
  tagValue?: string;
  search?: string;
};

type SecurityFindingFilter = {
  subscriptionId?: string;
  severity?: string;
  category?: string;
  source?: string;
  search?: string;
};

function tagsToList(tags: Record<string, string> | null | undefined) {
  return Object.entries(tags ?? {}).map(([key, value]) => ({ key, value }));
}

function toFloat(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatDate(value: unknown): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return String(value);
}

function rowToSecurityFinding(row: any): SecurityFinding {
  return {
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
  };
}

function toIsoDateTime(value: unknown): string | null {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function buildResourceScope(subscriptionId?: string) {
  const params: unknown[] = [];
  const where = ["is_deleted = FALSE"];

  if (subscriptionId) {
    params.push(subscriptionId.toLowerCase());
    where.push(`subscription_id = $${params.length}`);
  }

  return { where, params };
}

function buildJobScope(subscriptionId?: string) {
  const params: unknown[] = ["discovery"];
  const where = ["type = $1"];

  if (subscriptionId) {
    params.push(subscriptionId.toLowerCase());
    where.push(`subscription_id = $${params.length}`);
  }

  return { where, params };
}

async function cacheJson<T>(
  redis: RedisClient,
  key: string,
  ttlSeconds: number,
  compute: () => Promise<T>,
): Promise<T> {
  const cached = await redis.get(key);
  if (cached) {
    return JSON.parse(cached) as T;
  }

  const value = await compute();
  await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  return value;
}

async function loadSreOverview(context: ApiContext, subscriptionId?: string) {
  const resourceScope = buildResourceScope(subscriptionId);
  const jobScope = buildJobScope(subscriptionId);

  const [monitoringCountsResult, primaryResourcesResult, monitoredResourcesResult, latestDiscoveryResult, runWindowResult] = await Promise.all([
    context.pool.query(
      `
        SELECT
          COUNT(*) FILTER (WHERE type = 'microsoft.operationalinsights/workspaces')::int AS log_analytics_workspaces,
          COUNT(*) FILTER (WHERE type = 'microsoft.insights/components')::int AS application_insights_components,
          COUNT(*) FILTER (WHERE type = 'microsoft.insights/actiongroups')::int AS action_groups,
          COUNT(*) FILTER (WHERE type = 'microsoft.insights/metricalerts')::int AS metric_alerts,
          COUNT(*) FILTER (
            WHERE type IN ('microsoft.insights/scheduledqueryrules', 'microsoft.alertsmanagement/smartdetectoralertrules')
          )::int AS query_alerts,
          COUNT(*) FILTER (WHERE type = 'microsoft.insights/datacollectionrules')::int AS data_collection_rules
        FROM resources
        WHERE ${resourceScope.where.join(" AND ")}
      `,
      resourceScope.params,
    ),
    context.pool.query(
      `
        SELECT COUNT(*)::int AS count
        FROM resources
        WHERE ${resourceScope.where.join(" AND ")}
          AND array_length(regexp_split_to_array(type, '/'), 1) <= 2
          AND type NOT LIKE 'microsoft.insights/%'
          AND type NOT LIKE 'microsoft.operationalinsights/%'
          AND type NOT LIKE 'microsoft.alertsmanagement/%'
      `,
      resourceScope.params,
    ),
    context.pool.query(
      `
        SELECT COUNT(
          DISTINCT COALESCE(
            NULLIF(LOWER(properties ->> 'parentResourceId'), ''),
            LOWER(regexp_replace(id, '/providers/microsoft\\.insights/diagnosticsettings/[^/]+$', '', 'i'))
          )
        )::int AS count
        FROM resources
        WHERE ${resourceScope.where.join(" AND ")}
          AND type = 'microsoft.insights/diagnosticsettings'
          AND id ~* '/providers/microsoft\\.insights/diagnosticsettings/'
      `,
      resourceScope.params,
    ),
    context.pool.query(
      `
        SELECT MAX(completed_at) AS latest_discovery_at
        FROM jobs
        WHERE ${jobScope.where.join(" AND ")}
          AND status = 'succeeded'
      `,
      jobScope.params,
    ),
    context.pool.query(
      `
        SELECT
          COUNT(*)::int AS discovery_runs_7d,
          COUNT(*) FILTER (WHERE status IN ('failed', 'dead-lettered'))::int AS failed_discovery_runs_7d
        FROM jobs
        WHERE ${jobScope.where.join(" AND ")}
          AND scheduled_at >= NOW() - INTERVAL '7 days'
      `,
      jobScope.params,
    ),
  ]);

  const monitoringCounts = monitoringCountsResult.rows[0] ?? {};
  return buildSreOverview({
    totalPrimaryResources: Number(primaryResourcesResult.rows[0]?.count ?? 0),
    monitoredResources: Number(monitoredResourcesResult.rows[0]?.count ?? 0),
    logAnalyticsWorkspaces: Number(monitoringCounts.log_analytics_workspaces ?? 0),
    applicationInsightsComponents: Number(monitoringCounts.application_insights_components ?? 0),
    actionGroups: Number(monitoringCounts.action_groups ?? 0),
    metricAlerts: Number(monitoringCounts.metric_alerts ?? 0),
    queryAlerts: Number(monitoringCounts.query_alerts ?? 0),
    dataCollectionRules: Number(monitoringCounts.data_collection_rules ?? 0),
    latestDiscoveryAt: toIsoDateTime(latestDiscoveryResult.rows[0]?.latest_discovery_at),
    discoveryRuns7d: Number(runWindowResult.rows[0]?.discovery_runs_7d ?? 0),
    failedDiscoveryRuns7d: Number(runWindowResult.rows[0]?.failed_discovery_runs_7d ?? 0),
  });
}

async function countTaggedResources(context: ApiContext, subscriptionId?: string) {
  const params: unknown[] = [];
  const where = ["is_deleted = FALSE", "jsonb_typeof(tags) = 'object'", "tags <> '{}'::jsonb"];

  if (subscriptionId) {
    params.push(subscriptionId.toLowerCase());
    where.push(`subscription_id = $${params.length}`);
  }

  const result = await context.pool.query(
    `SELECT COUNT(*)::int AS count FROM resources WHERE ${where.join(" AND ")}`,
    params,
  );

  return Number(result.rows[0]?.count ?? 0);
}

async function buildRiskAssessmentResult(
  context: ApiContext,
  subscriptionId?: string,
): Promise<RiskAssessment> {
  const [securityOverview, sreOverview, totalResources, totalResourceGroups, taggedResources, findingRows] = await Promise.all([
    SecurityRepository.getSecurityOverview(context.pool, subscriptionId),
    loadSreOverview(context, subscriptionId),
    ResourceRepository.countResources(context.pool, { subscriptionId }),
    ResourceRepository.countResourceGroups(context.pool, { subscriptionId }),
    countTaggedResources(context, subscriptionId),
    SecurityRepository.listSecurityFindings(context.pool, {
      subscriptionId,
      limit: 5_000,
    }),
  ]);

  const remediationItems = findingRows.map((row: any) => buildSecurityRemediationItem(rowToSecurityFinding(row)));
  const remediationReadyCount = remediationItems.filter((item) => item.disposition === "Ready").length;
  const remediationResearchRequiredCount = remediationItems.filter(
    (item) => item.disposition === "ResearchRequired",
  ).length;
  const remediationHighPriorityCount = remediationItems.filter((item) => item.priority === "High").length;

  return buildRiskAssessment({
    scopeLabel: subscriptionId ? `Subscription ${subscriptionId}` : "Tenant-wide Azure estate",
    totalResources,
    totalResourceGroups,
    taggedResources,
    untaggedResources: Math.max(totalResources - taggedResources, 0),
    totalFindings: securityOverview.totalFindings,
    criticalFindings: securityOverview.criticalCount,
    highFindings: securityOverview.highCount,
    mediumFindings: securityOverview.mediumCount,
    lowFindings: securityOverview.lowCount,
    informationalFindings: securityOverview.informationalCount,
    activeAlerts: securityOverview.activeAlerts,
    unhealthyAssessments: securityOverview.unhealthyAssessments,
    internetExposedResources: securityOverview.internetExposedResources,
    publicAccessResources: securityOverview.publicAccessResources,
    legacyTlsResources: securityOverview.legacyTlsResources,
    secureScorePercent: securityOverview.secureScorePercent,
    remediationTotal: remediationItems.length,
    remediationReadyCount,
    remediationResearchRequiredCount,
    remediationHighPriorityCount,
    overallSreScore: sreOverview.overallScore,
    diagnosticCoveragePercent: sreOverview.diagnosticCoveragePercent,
    discoveryRuns7d: sreOverview.discoveryRuns7d,
    failedDiscoveryRuns7d: sreOverview.failedDiscoveryRuns7d,
    latestDiscoveryAt: sreOverview.latestDiscoveryAt,
    subscriptionsImpacted: subscriptionId ? 1 : securityOverview.subscriptions.length,
  });
}

function mapRiskAssessmentSnapshot(
  record: Awaited<ReturnType<typeof AssessmentRepository.getLatestRiskAssessmentSnapshot>>,
) {
  if (!record) {
    return null;
  }

  const assessment = record.assessment as unknown as RiskAssessment;
  return {
    id: record.id,
    createdAt: record.createdAt,
    generatedAt: assessment.generatedAt ?? record.createdAt,
    scopeLabel: record.scopeLabel,
    narrativeStatus: record.narrativeStatus,
    narrativeError: record.narrativeError ?? null,
    llmProvider: record.llmProvider ?? null,
    llmModel: record.llmModel ?? null,
    assessment,
    narrative: record.narrative ?? null,
  };
}

export const gqlResolvers = {
  Query: {
    resources: async (
      _root: unknown,
      args: { filter?: ResourceFilter; page?: number; pageSize?: number },
      context: ApiContext,
    ) => {
      const filters = {
        ...(args.filter ?? {}),
        page: args.page,
        pageSize: args.pageSize,
      };
      const [rows, totalCount] = await Promise.all([
        ResourceRepository.listResources(context.pool, filters),
        ResourceRepository.countResources(context.pool, args.filter ?? {}),
      ]);

      return {
        items: rows.map((row: any) => ({
          id: row.id,
          tenantId: row.tenant_id,
          subscriptionId: row.subscription_id,
          resourceGroup: row.resource_group,
          type: row.type,
          name: row.name,
          location: row.location,
          tags: tagsToList(row.tags),
          firstSeenAt: row.first_seen_at?.toISOString(),
          lastSeenAt: row.last_seen_at?.toISOString(),
          isDeleted: row.is_deleted,
        })),
        page: args.page ?? 1,
        pageSize: args.pageSize ?? 50,
        totalCount,
      };
    },

    resourceGroups: async (
      _root: unknown,
      args: { filter?: ResourceFilter; page?: number; pageSize?: number },
      context: ApiContext,
    ) => {
      const filters = {
        ...(args.filter ?? {}),
        page: args.page,
        pageSize: args.pageSize,
      };
      const [rows, totalCount] = await Promise.all([
        ResourceRepository.listResourceGroupSummaries(context.pool, filters),
        ResourceRepository.countResourceGroups(context.pool, args.filter ?? {}),
      ]);

      return {
        items: rows.map((row: any) => ({
          subscriptionId: row.subscription_id,
          resourceGroup: row.resource_group,
          location: row.location,
          resourceCount: Number(row.resource_count ?? 0),
        })),
        page: args.page ?? 1,
        pageSize: args.pageSize ?? 50,
        totalCount,
      };
    },

    resource: async (_root: unknown, args: { id: string }, context: ApiContext) => {
      const resource = await ResourceRepository.getResourceById(context.pool, args.id);
      if (!resource) {
        return null;
      }

      const costSeries = await CostRepository.getResourceCostSeries(
        context.pool,
        resource.id,
        new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        new Date().toISOString().slice(0, 10),
      );

      return {
        id: resource.id,
        tenantId: resource.tenant_id,
        subscriptionId: resource.subscription_id,
        resourceGroup: resource.resource_group,
        type: resource.type,
        name: resource.name,
        location: resource.location,
        tags: tagsToList(resource.tags),
        properties: JSON.stringify(resource.properties ?? {}, null, 2),
        firstSeenAt: resource.first_seen_at?.toISOString(),
        lastSeenAt: resource.last_seen_at?.toISOString(),
        isDeleted: resource.is_deleted,
        costSeries: costSeries.map((row: any) => ({
          date: formatDate(row.date),
          currency: row.currency,
          actualCost: toFloat(row.actual_cost),
          amortizedCost: toFloat(row.amortized_cost),
        })),
      };
    },

    costRollup: async (
      _root: unknown,
      args: { range: { startDate: string; endDate: string }; groupBy: string },
      context: ApiContext,
    ) => {
      const cacheKey = `cost:${args.range.startDate}:${args.range.endDate}:${args.groupBy}`;
      const points = await cacheJson(context.redis, cacheKey, 300, async () => {
        const rows = await CostRepository.getCostRollup(
          context.pool,
          args.range.startDate,
          args.range.endDate,
          args.groupBy,
        );

        return rows.map((row: any) => ({
          date: formatDate(row.date),
          groupValue: row.group_value,
          currency: row.currency,
          actualCost: toFloat(row.actual_cost),
          amortizedCost: toFloat(row.amortized_cost),
        }));
      });

      return { points };
    },

    sreOverview: async (
      _root: unknown,
      args: { subscriptionId?: string },
      context: ApiContext,
    ) => {
      const cacheKey = `sre-overview:${args.subscriptionId ?? "all"}`;
      return cacheJson(context.redis, cacheKey, 120, async () => await loadSreOverview(context, args.subscriptionId));
    },

    riskAssessment: async (
      _root: unknown,
      args: { subscriptionId?: string },
      context: ApiContext,
    ) => {
      const cacheKey = `risk-assessment:${args.subscriptionId ?? "all"}`;
      return cacheJson(
        context.redis,
        cacheKey,
        120,
        async () => await buildRiskAssessmentResult(context, args.subscriptionId),
      );
    },

    latestRiskAssessmentSnapshot: async (
      _root: unknown,
      args: { subscriptionId?: string },
      context: ApiContext,
    ) => {
      const snapshot = await AssessmentRepository.getLatestRiskAssessmentSnapshot(context.pool, {
        tenantId: context.tenantId,
        subscriptionId: args.subscriptionId,
      });

      return mapRiskAssessmentSnapshot(snapshot);
    },

    securityOverview: async (
      _root: unknown,
      args: { subscriptionId?: string },
      context: ApiContext,
    ) => {
      const cacheKey = `security-overview:${args.subscriptionId ?? "all"}`;
      return cacheJson(context.redis, cacheKey, 120, async () => (
        await SecurityRepository.getSecurityOverview(context.pool, args.subscriptionId)
      ));
    },

    securityFindings: async (
      _root: unknown,
      args: { filter?: SecurityFindingFilter; limit?: number },
      context: ApiContext,
    ) => {
      const filters = {
        ...(args.filter ?? {}),
        limit: args.limit,
      };
      const [rows, totalCount] = await Promise.all([
        SecurityRepository.listSecurityFindings(context.pool, filters),
        SecurityRepository.countSecurityFindings(context.pool, args.filter ?? {}),
      ]);

      return {
        items: rows.map((row: any) => {
          const finding = rowToSecurityFinding(row);
          return {
            ...finding,
            metadata: JSON.stringify(finding.metadata ?? {}),
          };
        }),
        totalCount,
      };
    },

    securityRemediations: async (
      _root: unknown,
      args: { filter?: SecurityFindingFilter; limit?: number },
      context: ApiContext,
    ) => {
      const cacheKey = `security-remediations:${JSON.stringify(args.filter ?? {})}:${args.limit ?? 500}`;
      return cacheJson(context.redis, cacheKey, 120, async () => {
        const rows = await SecurityRepository.listSecurityFindings(context.pool, {
          ...(args.filter ?? {}),
          limit: args.limit ?? 500,
        });
        const items = rows.map((row: any) => buildSecurityRemediationItem(rowToSecurityFinding(row)));

        return {
          items,
          totalCount: items.length,
          readyCount: items.filter((item) => item.disposition === "Ready").length,
          researchRequiredCount: items.filter((item) => item.disposition === "ResearchRequired").length,
          highPriorityCount: items.filter((item) => item.priority === "High").length,
        };
      });
    },

    tagCoverage: async (
      _root: unknown,
      args: { scope: { subscriptionId?: string; tagKey?: string }; range: { startDate: string; endDate: string } },
      context: ApiContext,
    ) => {
      const params: unknown[] = [args.range.startDate, args.range.endDate];
      const conditions = ["last_seen_at::date >= $1", "last_seen_at::date <= $2", "is_deleted = FALSE"];

      if (args.scope.subscriptionId) {
        params.push(args.scope.subscriptionId.toLowerCase());
        conditions.push(`subscription_id = $${params.length}`);
      }

      const totalSql = `SELECT COUNT(*) AS count FROM resources WHERE ${conditions.join(" AND ")}`;
      const totalResult = await context.pool.query(totalSql, params);
      const totalResources = Number(totalResult.rows[0]?.count ?? 0);

      let taggedResources = 0;
      if (args.scope.tagKey) {
        params.push(args.scope.tagKey.toLowerCase());
        const taggedSql = `SELECT COUNT(*) AS count FROM resources WHERE ${conditions.join(
          " AND ",
        )} AND tags ? $${params.length}`;
        const taggedResult = await context.pool.query(taggedSql, params);
        taggedResources = Number(taggedResult.rows[0]?.count ?? 0);
      } else {
        const taggedSql = `SELECT COUNT(*) AS count FROM resources WHERE ${conditions.join(
          " AND ",
        )} AND jsonb_typeof(tags) = 'object' AND tags <> '{}'::jsonb`;
        const taggedResult = await context.pool.query(taggedSql, params);
        taggedResources = Number(taggedResult.rows[0]?.count ?? 0);
      }

      const untaggedResources = Math.max(totalResources - taggedResources, 0);
      const percentTagged = totalResources === 0 ? 0 : (taggedResources / totalResources) * 100;

      return {
        totalResources,
        taggedResources,
        untaggedResources,
        percentTagged,
      };
    },

    jobRuns: async (
      _root: unknown,
      args: { type?: "discovery" | "cost" | "security"; status?: JobStatus; limit?: number },
      context: ApiContext,
    ) => {
      const jobs = await JobRepository.listJobs(context.pool, args);
      return {
        items: jobs.map((job: any) => ({
          id: job.id,
          type: job.type,
          status: job.status,
          tenantId: job.tenant_id,
          subscriptionId: job.subscription_id,
          correlationId: job.correlation_id,
          scheduledAt: job.scheduled_at?.toISOString(),
          startedAt: job.started_at?.toISOString(),
          completedAt: job.completed_at?.toISOString(),
          errorMessage: job.error_message,
        })),
      };
    },
  },

  Mutation: {
    runDiscovery: async (
      _root: unknown,
      args: { subscriptionIds?: string[] },
      context: ApiContext,
    ) => {
      requireRole(context.request, "analyst");

      const subscriptions =
        args.subscriptionIds && args.subscriptionIds.length > 0
          ? args.subscriptionIds
          : (
              await context.pool.query("SELECT id FROM subscriptions ORDER BY id ASC")
            ).rows.map((row) => row.id as string);

      const jobs = [];
      for (const subscriptionId of subscriptions) {
        const jobId = uuidv4();
        const correlationId = uuidv4();
        const scheduledAt = new Date().toISOString();

        await JobRepository.createJob(context.pool, {
          id: jobId,
          type: "discovery",
          status: "queued",
          tenantId: context.tenantId,
          subscriptionId,
          correlationId,
          scheduledAt,
        });

        await context.queue.enqueueDiscoveryJob({
          jobId,
          tenantId: context.tenantId,
          subscriptionId,
          correlationId,
          scheduledAt,
        });

        jobs.push({
          id: jobId,
          type: "discovery",
          status: "queued",
          tenantId: context.tenantId,
          subscriptionId,
          correlationId,
          scheduledAt,
          startedAt: null,
          completedAt: null,
          errorMessage: null,
        });
      }

      await AuditRepository.recordAuditEvent(context.pool, {
        actorId: context.request.user.id,
        actorEmail: context.request.user.email,
        action: "discovery.run",
        entityType: "job",
        metadata: { subscriptions: subscriptions.length },
      });

      return { items: jobs };
    },

    runCost: async (
      _root: unknown,
      args: { date: string; subscriptionIds?: string[] },
      context: ApiContext,
    ) => {
      requireRole(context.request, "analyst");

      const subscriptions =
        args.subscriptionIds && args.subscriptionIds.length > 0
          ? args.subscriptionIds
          : (
              await context.pool.query("SELECT id FROM subscriptions ORDER BY id ASC")
            ).rows.map((row) => row.id as string);

      const jobs = [];
      for (const subscriptionId of subscriptions) {
        const jobId = uuidv4();
        const correlationId = uuidv4();
        const scheduledAt = new Date().toISOString();

        await JobRepository.createJob(context.pool, {
          id: jobId,
          type: "cost",
          status: "queued",
          tenantId: context.tenantId,
          subscriptionId,
          correlationId,
          scheduledAt,
        });

        await context.queue.enqueueCostJob({
          jobId,
          subscriptionId,
          date: args.date,
          exportPath: `${subscriptionId}/${args.date}`,
          correlationId,
        });

        jobs.push({
          id: jobId,
          type: "cost",
          status: "queued",
          tenantId: context.tenantId,
          subscriptionId,
          correlationId,
          scheduledAt,
          startedAt: null,
          completedAt: null,
          errorMessage: null,
        });
      }

      await AuditRepository.recordAuditEvent(context.pool, {
        actorId: context.request.user.id,
        actorEmail: context.request.user.email,
        action: "cost.run",
        entityType: "job",
        metadata: { date: args.date, subscriptions: subscriptions.length },
      });

      return { items: jobs };
    },

    generateRiskAssessment: async (
      _root: unknown,
      args: { subscriptionId?: string },
      context: ApiContext,
    ) => {
      requireRole(context.request, "analyst");

      const assessment = await buildRiskAssessmentResult(context, args.subscriptionId);
      const narrativeResult = await context.assessmentNarrative.generateNarrative(assessment);

      const snapshot = await AssessmentRepository.createRiskAssessmentSnapshot(context.pool, {
        tenantId: context.tenantId,
        subscriptionId: args.subscriptionId,
        scopeLabel: assessment.scopeLabel,
        assessment: assessment as unknown as Record<string, unknown>,
        narrative: narrativeResult.narrative as unknown as Record<string, unknown> | null,
        narrativeStatus: narrativeResult.status,
        narrativeError: narrativeResult.error ?? null,
        llmProvider: narrativeResult.provider ?? null,
        llmModel: narrativeResult.model ?? null,
        createdBy: context.request.user.email,
      });

      await AuditRepository.recordAuditEvent(context.pool, {
        actorId: context.request.user.id,
        actorEmail: context.request.user.email,
        action: "risk-assessment.generate",
        entityType: "risk-assessment-snapshot",
        entityId: snapshot.id,
        metadata: {
          subscriptionId: args.subscriptionId ?? null,
          scopeLabel: assessment.scopeLabel,
          narrativeStatus: narrativeResult.status,
          llmProvider: narrativeResult.provider ?? null,
          llmModel: narrativeResult.model ?? null,
        },
      });

      return mapRiskAssessmentSnapshot(snapshot);
    },
  },
};
