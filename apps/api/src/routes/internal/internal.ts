import { createHash, timingSafeEqual } from "node:crypto";

import type { FastifyPluginAsync } from "fastify";

import { runDailySponsorships } from "../../jobs/daily-sponsorships";
import type { Mailer } from "../../services/mailer";
import type { SourceUrls } from "../../services/sync";
import { syncRoutes } from "./sync";

interface InternalRoutesOptions {
  token: string;
  sources: SourceUrls;
  mailer: Mailer | null;
  webOrigin: string;
}

const hash = (text: string) => createHash("sha256").update(text).digest();

/** Scheduled jobs. The workflows in .github/workflows call them with a secret token. */
export const internalRoutes: FastifyPluginAsync<InternalRoutesOptions> = async (
  app,
  { token, sources, mailer, webOrigin },
) => {
  // Compare hashes, because timingSafeEqual needs equal lengths.
  const expected = hash(`Bearer ${token}`);

  // Not onRequest: wrong tokens must count towards each route's rate limit first.
  app.addHook("preHandler", async (request, reply) => {
    reply.header("cache-control", "no-store");
    if (!timingSafeEqual(hash(request.headers.authorization ?? ""), expected)) {
      return reply
        .code(401)
        .send({ statusCode: 401, error: "Unauthorized", message: "Invalid token" });
    }
  });

  await app.register(syncRoutes, { sources });

  // Called every day by .github/workflows/daily-sponsorships.yml.
  app.post(
    "/sponsorships/daily",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request) =>
      runDailySponsorships(app.db, {
        mailer,
        webOrigin,
        // SMTP errors can contain email addresses, so only log what kind of error it was.
        logFailure: (error) => {
          const code = (error as { code?: unknown } | null)?.code;
          request.log.error(`A renewal reminder failed: ${typeof code === "string" ? code : "?"}`);
        },
      }),
  );
};
