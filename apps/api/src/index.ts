import Fastify from "fastify";
import cors from "@fastify/cors";
import mercurius from "mercurius";
import { Redis, type Redis as RedisClient } from "ioredis";
import { getPool } from "@threat-hound/data";
import { loadAppEnv } from "./env.js";
import { gqlResolvers, type ApiContext } from "./graphql/resolvers.js";
import { gqlSchema } from "./graphql/schema.js";
import { createAuthHook } from "./auth.js";
import { registerRestRoutes } from "./routes/rest.js";
import { loadConfig } from "./config.js";
import { QueuePublisher } from "./services/queue.js";
import { createAssessmentNarrativeService, type AssessmentNarrativeService } from "./services/assessment-llm.js";

loadAppEnv(import.meta.url);

declare module "fastify" {
  interface FastifyInstance {
    dependencies: {
      pool: ReturnType<typeof getPool>;
      redis: RedisClient;
      queue: QueuePublisher;
      tenantId: string;
      assessmentNarrative: AssessmentNarrativeService;
    };
  }
}

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const server = Fastify({ logger: true });
  const pool = getPool();
  const redis = new Redis(config.redisUrl);

  const queue = new QueuePublisher({
    connectionString: config.serviceBusConnectionString,
    discoveryQueue: config.discoveryQueue,
    costQueue: config.costQueue,
  });
  const assessmentNarrative = createAssessmentNarrativeService(config.assessmentLlm);

  server.decorate("dependencies", {
    pool,
    redis,
    queue,
    tenantId: config.tenantId ?? "unknown-tenant",
    assessmentNarrative,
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
      redis,
      queue,
      tenantId: config.tenantId ?? "unknown-tenant",
      assessmentNarrative,
    }),
    graphiql: process.env.NODE_ENV !== "production",
  });

  await registerRestRoutes(server);

  const close = async () => {
    await queue.close();
    await redis.quit();
    await pool.end();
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
