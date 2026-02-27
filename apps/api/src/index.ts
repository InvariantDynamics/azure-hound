import Fastify from "fastify";
import cors from "@fastify/cors";
import mercurius from "mercurius";
import { Redis, type Redis as RedisClient } from "ioredis";
import { getPool } from "@azure-inventory/data";
import { gqlResolvers, type ApiContext } from "./graphql/resolvers.js";
import { gqlSchema } from "./graphql/schema.js";
import { createAuthHook } from "./auth.js";
import { registerRestRoutes } from "./routes/rest.js";
import { loadConfig } from "./config.js";
import { QueuePublisher } from "./services/queue.js";
import { createGraphStore } from "./services/graph.js";

declare module "fastify" {
  interface FastifyInstance {
    dependencies: {
      pool: ReturnType<typeof getPool>;
      redis: RedisClient;
      queue: QueuePublisher;
      graphStore: ReturnType<typeof createGraphStore>;
      tenantId: string;
    };
  }
}

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const server = Fastify({ logger: true });
  const pool = getPool();
  const redis = new Redis(config.redisUrl);
  const graphStore = createGraphStore({
    endpoint: config.cosmos?.endpoint,
    database: config.cosmos?.database,
    graph: config.cosmos?.graph,
    key: config.cosmos?.key,
  });

  const queue = new QueuePublisher({
    connectionString: config.serviceBusConnectionString,
    discoveryQueue: config.discoveryQueue,
    costQueue: config.costQueue,
  });

  server.decorate("dependencies", {
    pool,
    redis,
    queue,
    graphStore,
    tenantId: config.tenantId ?? "unknown-tenant",
  });

  await server.register(cors, {
    origin: true,
    credentials: true,
  });

  server.addHook("preHandler", createAuthHook(config.auth));

  await server.register(mercurius as any, {
    schema: gqlSchema,
    resolvers: gqlResolvers,
    context: (request: any): ApiContext => ({
      request,
      pool,
      graphStore,
      redis,
      queue,
      tenantId: config.tenantId ?? "unknown-tenant",
    }),
    graphiql: process.env.NODE_ENV !== "production",
  });

  await registerRestRoutes(server);

  const close = async () => {
    await queue.close();
    await redis.quit();
    await pool.end();
    const maybeClose = graphStore as { close?: () => Promise<void> };
    await maybeClose.close?.();
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", close);
  process.on("SIGTERM", close);

  await server.listen({ port: config.port, host: config.host });
}

bootstrap().catch((error) => {
  console.error(error);
  process.exit(1);
});
