import cookie from "@fastify/cookie";
import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";

import type { Config } from "./config";
import { corsPlugin } from "./plugins/cors";
import { dbPlugin } from "./plugins/db";
import { errorHandlerPlugin } from "./plugins/error-handler";
import { rateLimitPlugin } from "./plugins/rate-limit";
import { adminRoutes } from "./routes/admin/admin";
import { agencyRoutes } from "./routes/agency/agency";
import { internalRoutes } from "./routes/internal/internal";
import { paymentRoutes } from "./routes/payments/payments";
import { healthRoutes } from "./routes/public/health";
import { clickRoutes, sponsorRoutes } from "./routes/public/sponsors";
import { visaRoutes } from "./routes/public/visa";
import { createMailer } from "./services/mailer";
import { DEFAULT_GATEWAYS, type PaymentGateway } from "./services/payments/gateway";
import { getSourceUrls } from "./services/sync";

type LoggerStream = { write(message: string): void };

export async function buildApp(
  config: Config,
  logStream?: LoggerStream,
  gateways: readonly PaymentGateway[] = DEFAULT_GATEWAYS,
): Promise<FastifyInstance> {
  const logger: FastifyServerOptions["logger"] = {
    level: config.LOG_LEVEL,
    // Fastify's default request serializer logs the client IP, which we must never store.
    serializers: {
      req: (request) => ({ method: request.method, url: request.url }),
    },
    ...(logStream ? { stream: logStream } : {}),
  };

  const app = Fastify({ logger, trustProxy: config.TRUST_PROXY ?? false });

  await app.register(errorHandlerPlugin);
  await app.register(dbPlugin, { url: config.DATABASE_URL });
  await app.register(corsPlugin, { origin: config.WEB_ORIGIN });
  await app.register(rateLimitPlugin);
  await app.register(cookie);
  await app.register(healthRoutes, { prefix: "/api" });
  await app.register(visaRoutes, { prefix: "/api" });
  await app.register(sponsorRoutes, { prefix: "/api", webOrigin: config.WEB_ORIGIN, gateways });
  await app.register(clickRoutes, { webOrigin: config.WEB_ORIGIN });
  await app.register(agencyRoutes, {
    prefix: "/api/agency",
    webOrigin: config.WEB_ORIGIN,
    gateways,
    limits: {
      maxDailySignups: config.MAX_DAILY_SIGNUPS,
      maxUnverifiedBytes: config.MAX_UNVERIFIED_STORAGE_MB * 1024 * 1024,
    },
  });
  await app.register(paymentRoutes, { prefix: "/api/payments", gateways });
  await app.register(adminRoutes, {
    prefix: "/api/admin",
    webOrigin: config.WEB_ORIGIN,
    webhook: config.REBUILD_WEBHOOK_URL
      ? { url: config.REBUILD_WEBHOOK_URL, token: config.REBUILD_WEBHOOK_TOKEN ?? null }
      : null,
  });
  if (config.SYNC_TOKEN) {
    await app.register(internalRoutes, {
      prefix: "/api/internal",
      token: config.SYNC_TOKEN,
      sources: getSourceUrls(config),
      webOrigin: config.WEB_ORIGIN,
      mailer:
        config.SMTP_URL && config.MAIL_FROM
          ? createMailer(config.SMTP_URL, config.MAIL_FROM)
          : null,
    });
  }

  return app;
}
