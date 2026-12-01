import {
  fileParamsSchema,
  idParamsSchema,
  impressionRequestSchema,
  type PricesResponse,
  reportRequestSchema,
} from "@iran-pass/shared";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";

import { AppError } from "../../services/errors";
import { findFileAccess, readFile } from "../../services/files";
import type { PaymentGateway } from "../../services/payments/gateway";
import { listPayablePrices } from "../../services/slots";
import {
  findClickTarget,
  findSponsorshipCountry,
  saveClick,
  saveImpressions,
  saveReport,
  type Visitor,
} from "../../services/tracking";
import { parse } from "../parse";
import { SessionManager } from "../session";

const getVisitor = ({ ip, headers }: FastifyRequest): Visitor => ({
  ip,
  userAgent: headers["user-agent"] ?? "",
});

interface SponsorRoutesOptions {
  webOrigin: string;
  gateways: readonly PaymentGateway[];
}

export const sponsorRoutes: FastifyPluginAsync<SponsorRoutesOptions> = async (
  app,
  { webOrigin, gateways },
) => {
  const admins = new SessionManager(app.db, "ADMIN", "admin", webOrigin);
  const agencies = new SessionManager(app.db, "AGENCY", "agency", webOrigin);

  app.get("/sponsorship-prices", async (_request, reply): Promise<PricesResponse> => {
    reply.header("cache-control", "no-cache");
    return { prices: await listPayablePrices(app.db, gateways) };
  });

  app.post(
    "/events/impression",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const { sponsorshipIds } = parse(impressionRequestSchema, request.body);
      await saveImpressions(app.db, sponsorshipIds, getVisitor(request));
      return reply.code(204).send();
    },
  );

  app.post(
    "/reports",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      await saveReport(app.db, parse(reportRequestSchema, request.body), getVisitor(request));
      return reply.code(204).send();
    },
  );

  // Logos of verified agencies are public. Everything else is only for its owner and admins.
  app.get("/files/:id", async (request, reply) => {
    const { id } = parse(fileParamsSchema, request.params);
    const access = await findFileAccess(app.db, id);
    if (!access) throw new AppError("NOT_FOUND");
    if (!access.isPublic) {
      const agency = await agencies.findUser(request);
      const mayRead = agency?.id === access.ownerUserId || (await admins.findUser(request));
      // Not 403, so that nobody can find out which files exist.
      if (!mayRead) throw new AppError("NOT_FOUND");
    }
    const file = await readFile(app.db, id);
    if (!file) throw new AppError("NOT_FOUND");
    return sendFile(reply, file, access.isPublic);
  });
};

/** Uploaded files come from strangers, so browsers must never run anything in them. */
function sendFile(
  reply: FastifyReply,
  { contentType, data }: { contentType: string; data: Buffer },
  isPublic: boolean,
) {
  return reply
    .headers({
      "content-type": contentType,
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": contentType === "application/pdf" ? "attachment" : "inline",
      // Short, because a logo stops being public when its agency is suspended.
      "cache-control": isPublic ? "public, max-age=300" : "private, no-store",
    })
    .send(data);
}

/** The only way from the website to an agency's website. Never under /api. */
export const clickRoutes: FastifyPluginAsync<{ webOrigin: string }> = async (
  app,
  { webOrigin },
) => {
  app.get(
    "/go/:id",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      reply.headers({ "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" });
      const { id } = parse(idParamsSchema, request.params);
      const target = await findClickTarget(app.db, id);
      if (!target) {
        // Never send anyone to an agency that has been removed. "/" picks the language.
        const iso2 = await findSponsorshipCountry(app.db, id);
        return reply.redirect(`${webOrigin}/${iso2 ? `?country=${iso2}` : ""}`, 302);
      }

      // Browsers can load a link before anyone clicks on it.
      const purpose = request.headers["sec-purpose"] ?? request.headers.purpose;
      if (request.method === "GET" && !purpose) {
        try {
          await saveClick(app.db, target, getVisitor(request));
        } catch (error) {
          // Counting must never stop a visitor.
          request.log.error(error);
        }
      }
      return reply.redirect(target.url, 302);
    },
  );
};
