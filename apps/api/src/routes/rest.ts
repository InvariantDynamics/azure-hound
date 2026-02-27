import type { FastifyInstance } from "fastify";
import { v4 as uuidv4 } from "uuid";
import { AuditRepository, JobRepository } from "@azure-inventory/data";
import { requireRole } from "../auth.js";

export async function registerRestRoutes(server: FastifyInstance): Promise<void> {
  server.get("/v1/health", async () => ({ status: "ok" }));

  server.get("/v1/ready", async () => {
    await server.dependencies.pool.query("SELECT 1");
    await server.dependencies.redis.ping();
    return { status: "ready" };
  });

  server.post<{ Body: { subscriptionIds?: string[] } }>("/v1/jobs/discovery/run", async (request, reply) => {
    requireRole(request, "analyst");

    const subscriptions =
      request.body.subscriptionIds && request.body.subscriptionIds.length > 0
        ? request.body.subscriptionIds
        : (
            await server.dependencies.pool.query("SELECT id FROM subscriptions ORDER BY id ASC")
          ).rows.map((row: any) => row.id as string);

    const results = [];
    for (const subscriptionId of subscriptions) {
      const jobId = uuidv4();
      const correlationId = uuidv4();
      const scheduledAt = new Date().toISOString();

      await JobRepository.createJob(server.dependencies.pool, {
        id: jobId,
        type: "discovery",
        tenantId: server.dependencies.tenantId,
        subscriptionId,
        correlationId,
        scheduledAt,
      });

      await server.dependencies.queue.enqueueDiscoveryJob({
        jobId,
        tenantId: server.dependencies.tenantId,
        subscriptionId,
        correlationId,
        scheduledAt,
      });

      results.push({ jobId, subscriptionId, status: "queued" });
    }

    await AuditRepository.recordAuditEvent(server.dependencies.pool, {
      actorId: request.user.id,
      actorEmail: request.user.email,
      action: "rest.discovery.run",
      entityType: "job",
      metadata: { count: results.length },
    });

    return reply.send({ items: results });
  });

  server.post<{ Body: { date: string; subscriptionIds?: string[] } }>(
    "/v1/jobs/cost/run",
    async (request, reply) => {
      requireRole(request, "analyst");

      const subscriptions =
        request.body.subscriptionIds && request.body.subscriptionIds.length > 0
          ? request.body.subscriptionIds
          : (
              await server.dependencies.pool.query("SELECT id FROM subscriptions ORDER BY id ASC")
            ).rows.map((row: any) => row.id as string);

      const results = [];
      for (const subscriptionId of subscriptions) {
        const jobId = uuidv4();
        const correlationId = uuidv4();
        const scheduledAt = new Date().toISOString();

        await JobRepository.createJob(server.dependencies.pool, {
          id: jobId,
          type: "cost",
          tenantId: server.dependencies.tenantId,
          subscriptionId,
          correlationId,
          scheduledAt,
        });

        await server.dependencies.queue.enqueueCostJob({
          jobId,
          subscriptionId,
          date: request.body.date,
          exportPath: `${subscriptionId}/${request.body.date}`,
          correlationId,
        });

        results.push({ jobId, subscriptionId, status: "queued" });
      }

      await AuditRepository.recordAuditEvent(server.dependencies.pool, {
        actorId: request.user.id,
        actorEmail: request.user.email,
        action: "rest.cost.run",
        entityType: "job",
        metadata: { date: request.body.date, count: results.length },
      });

      return reply.send({ items: results });
    },
  );

  server.get<{ Params: { id: string } }>("/v1/jobs/:id", async (request, reply) => {
    requireRole(request, "viewer");

    const job = await JobRepository.getJob(server.dependencies.pool, request.params.id);
    if (!job) {
      return reply.status(404).send({ message: "Job not found" });
    }

    return reply.send(job);
  });

  server.post<{ Body: { filters?: Record<string, unknown> } }>("/v1/exports/csv", async (request, reply) => {
    requireRole(request, "analyst");
    const id = uuidv4();

    await server.dependencies.pool.query(
      `
        INSERT INTO export_requests (id, requested_by, format, filters, status)
        VALUES ($1, $2, 'csv', $3::jsonb, 'queued')
      `,
      [id, request.user.email, JSON.stringify(request.body.filters ?? {})],
    );

    return reply.status(202).send({ id, status: "queued" });
  });

  server.post<{ Body: { filters?: Record<string, unknown> } }>(
    "/v1/exports/parquet",
    async (request, reply) => {
      requireRole(request, "analyst");
      const id = uuidv4();

      await server.dependencies.pool.query(
        `
        INSERT INTO export_requests (id, requested_by, format, filters, status)
        VALUES ($1, $2, 'parquet', $3::jsonb, 'queued')
      `,
        [id, request.user.email, JSON.stringify(request.body.filters ?? {})],
      );

      return reply.status(202).send({ id, status: "queued" });
    },
  );
}
