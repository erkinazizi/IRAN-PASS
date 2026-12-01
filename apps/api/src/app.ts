import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";

import type { Config } from "./config";
import { corsPlugin } from "./plugins/cors";
import { dbPlugin } from "./plugins/db";
import { errorHandlerPlugin } from "./plugins/error-handler";
import { rateLimitPlugin } from "./plugins/rate-limit";
import { adminRoutes } from "./routes/admin/admin";
import { syncRoutes } from "./routes/internal/sync";
import { healthRoutes } from "./routes/public/health";
import { visaRoutes } from "./routes/public/visa";
import { getSourceUrls } from "./services/sync";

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
  await app.register(adminRoutes, {
    prefix: "/api/admin",
    webOrigin: config.WEB_ORIGIN,
    webhook: config.REBUILD_WEBHOOK_URL
      ? { url: config.REBUILD_WEBHOOK_URL, token: config.REBUILD_WEBHOOK_TOKEN ?? null }
      : null,
  });
  if (config.SYNC_TOKEN) {
    await app.register(syncRoutes, {
      prefix: "/api/internal",
      token: config.SYNC_TOKEN,
      sources: getSourceUrls(config),
    });
  }

  return app;
}
