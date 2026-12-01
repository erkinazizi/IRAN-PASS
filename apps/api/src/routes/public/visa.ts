import etag from "@fastify/etag";
import { langQuerySchema, visaCountryParamsSchema } from "@iran-pass/shared";
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { z } from "zod";

import {
  getCurrentVisas,
  getStats,
  getVisaCountry,
  getVisaExport,
} from "../../services/visa-queries";

const CACHE_CONTROL = "public, max-age=3600";

function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw Object.assign(new Error(z.prettifyError(result.error)), { statusCode: 400 });
}

/** Only found data may be cached: a 404 can turn into data as soon as an admin publishes. */
function sendCached(
  reply: FastifyReply,
  data: object | null,
  notFoundMessage: string,
  cacheControl = CACHE_CONTROL,
) {
  if (data) return reply.header("cache-control", cacheControl).send(data);
  return reply
    .code(404)
    .header("cache-control", "no-store")
    .send({ statusCode: 404, error: "Not Found", message: notFoundMessage });
}

const NOTHING_PUBLISHED = "No visa data has been published yet";

export const visaRoutes: FastifyPluginAsync = async (app) => {
  await app.register(etag);

  app.get("/visa/current", async (request, reply) => {
    const { lang } = parse(langQuerySchema, request.query);
    return sendCached(reply, await getCurrentVisas(app.db, lang), NOTHING_PUBLISHED);
  });

  // Used by website builds, which would otherwise need a request per country and language.
  // A build starts right after publishing, so it must never get an older cached copy.
  app.get("/visa/export", async (_request, reply) =>
    sendCached(reply, await getVisaExport(app.db), NOTHING_PUBLISHED, "no-cache"),
  );

  app.get("/visa/:iso2", async (request, reply) => {
    const { lang } = parse(langQuerySchema, request.query);
    const { iso2 } = parse(visaCountryParamsSchema, request.params);
    const country = await getVisaCountry(app.db, iso2, lang);
    return sendCached(reply, country, `No published visa data for ${iso2}`);
  });

  app.get("/stats", async (request, reply) => {
    const { lang } = parse(langQuerySchema, request.query);
    return sendCached(reply, await getStats(app.db, lang), NOTHING_PUBLISHED);
  });
};
