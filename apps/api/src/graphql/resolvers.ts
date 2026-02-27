import { v4 as uuidv4 } from "uuid";
import type { FastifyRequest } from "fastify";
import type { Pool } from "pg";
import {
  AuditRepository,
  CostRepository,
  JobRepository,
  ResourceRepository,
} from "@azure-inventory/data";
import type { JobStatus } from "@azure-inventory/contracts";
import type { GraphStore } from "@azure-inventory/core";
import type { Redis as RedisClient } from "ioredis";
import { requireRole } from "../auth.js";
import type { QueuePublisher } from "../services/queue.js";

export type ApiContext = {
  request: FastifyRequest;
  pool: Pool;
  graphStore: GraphStore;
  redis: RedisClient;
  queue: QueuePublisher;
  tenantId: string;
};

type ResourceFilter = {
  subscriptionId?: string;
  resourceType?: string;
  location?: string;
  tagKey?: string;
  tagValue?: string;
  search?: string;
};

function tagsToList(tags: Record<string, string> | null | undefined) {
  return Object.entries(tags ?? {}).map(([key, value]) => ({ key, value }));
}

function toFloat(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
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

export const gqlResolvers = {
  Query: {
    resources: async (
      _root: unknown,
      args: { filter?: ResourceFilter; page?: number; pageSize?: number },
      context: ApiContext,
    ) => {
      const rows = await ResourceRepository.listResources(context.pool, {
        ...(args.filter ?? {}),
        page: args.page,
        pageSize: args.pageSize,
      });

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
          date: String(row.date),
          currency: row.currency,
          actualCost: toFloat(row.actual_cost),
          amortizedCost: toFloat(row.amortized_cost),
        })),
      };
    },

    graph: async (
      _root: unknown,
      args: { rootId: string; depth?: number; edgeTypes?: string[] },
      context: ApiContext,
    ) => {
      const cacheKey = `graph:${args.rootId}:${args.depth ?? 2}:${(args.edgeTypes ?? []).join(",")}`;
      return cacheJson(context.redis, cacheKey, 30, async () => {
        const graph = await context.graphStore.getSubgraph(args.rootId, args.depth ?? 2, args.edgeTypes);
        return {
          nodes: graph.nodes.map((node: any) => ({
            ...node,
            properties: JSON.stringify(node.properties ?? {}),
          })),
          edges: graph.edges,
        };
      });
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
          date: String(row.date),
          groupValue: row.group_value,
          currency: row.currency,
          actualCost: toFloat(row.actual_cost),
          amortizedCost: toFloat(row.amortized_cost),
        }));
      });

      return { points };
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
      args: { type?: "discovery" | "cost"; status?: JobStatus; limit?: number },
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
  },
};
