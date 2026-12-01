import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";

import type { Config } from "./config";
import { corsPlugin } from "./plugins/cors";
import { dbPlugin } from "./plugins/db";
import { errorHandlerPlugin } from "./plugins/error-handler";
import { rateLimitPlugin } from "./plugins/rate-limit";
import { healthRoutes } from "./routes/public/health";
import { visaRoutes } from "./routes/public/visa";

type LoggerStream = { write(message: string): void };

export async function buildApp(config: Config, logStream?: LoggerStream): Promise<FastifyInstance> {
  const logger: FastifyServerOptions["logger"] = {
    level: config.LOG_LEVEL,
    // Fastify's default request serializer logs the client IP, which we must never store.
    serializers: {
      req: (request) => ({ method: request.method, url: request.url }),
    },
    ...(logStream ? { stream: logStream } : {}),
  };

  const app = Fastify({ logger });

  await app.register(errorHandlerPlugin);
  await app.register(dbPlugin, { url: config.DATABASE_URL });
  await app.register(corsPlugin, { origin: config.WEB_ORIGIN });
  await app.register(rateLimitPlugin);
  await app.register(healthRoutes, { prefix: "/api" });
  await app.register(visaRoutes, { prefix: "/api" });

  return app;
}
