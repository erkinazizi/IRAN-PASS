import {
  agencyProfileSchema,
  agencyRegisterRequestSchema,
  DOCUMENT_TYPES,
  idParamsSchema,
  langQuerySchema,
  MAX_DOCUMENT_BYTES,
  orderRequestSchema,
  slotsQuerySchema,
  statsQuerySchema,
} from "@iran-pass/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";

import {
  type AgencyLimits,
  findAgencyId,
  getAgency,
  registerAgency,
  replaceAgencyFile,
  updateAgency,
} from "../../services/agencies";
import { AppError } from "../../services/errors";
import {
  cancelOwnOrder,
  createOrder,
  listAgencyPayments,
  listAgencySponsorships,
  saveReceipt,
} from "../../services/orders";
import type { PaymentGateway } from "../../services/payments/gateway";
import { getSlots, listSponsorCountries } from "../../services/slots";
import { getAgencyStats } from "../../services/tracking";
import { parse } from "../parse";
import { SessionManager } from "../session";

interface AgencyRoutesOptions {
  webOrigin: string;
  gateways: readonly PaymentGateway[];
  limits: AgencyLimits;
}

export const agencyRoutes: FastifyPluginAsync<AgencyRoutesOptions> = async (
  app,
  { webOrigin, gateways, limits },
) => {
  const session = new SessionManager(app.db, "AGENCY", "agency", webOrigin);
  app.addHook("onRequest", session.checkOrigin);

  // Both hash a password, which is slow and uses a lot of memory on purpose.
  const passwordLimit = { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } };
  app.post("/login", passwordLimit, session.logIn);
  app.post("/register", passwordLimit, async (request, reply) => {
    const values = parse(agencyRegisterRequestSchema, request.body);
    const { token, user } = await registerAgency(app.db, values, limits);
    return session.setToken(reply, token).code(201).send(user);
  });

  await app.register(async (agency) => {
    agency.addHook("onRequest", session.requireUser);
    const getAgencyId = (request: FastifyRequest) =>
      findAgencyId(app.db, session.getUser(request).id);

    agency.post("/logout", session.logOut);

    agency.get("/me", async (request) => getAgency(app.db, await getAgencyId(request)));

    agency.put("/me", async (request, reply) => {
      const values = parse(agencyProfileSchema, request.body);
      await updateAgency(app.db, await getAgencyId(request), values);
      return reply.code(204).send();
    });

    agency.get("/slots/countries", async (request) =>
      listSponsorCountries(app.db, parse(langQuerySchema, request.query).lang),
    );

    agency.get("/slots/available", async (request) => {
      const { country, lang } = parse(slotsQuerySchema, request.query);
      return getSlots(app.db, gateways, await getAgencyId(request), country, lang);
    });

    agency.get("/sponsorships", async (request) => {
      const { lang } = parse(langQuerySchema, request.query);
      return listAgencySponsorships(app.db, await getAgencyId(request), lang);
    });

    agency.post(
      "/sponsorships",
      { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
      async (request, reply) => {
        const order = parse(orderRequestSchema, request.body);
        const agencyId = await getAgencyId(request);
        return reply.code(201).send(await createOrder(app.db, gateways, agencyId, order));
      },
    );

    agency.get("/payments", async (request) => {
      const { lang } = parse(langQuerySchema, request.query);
      return listAgencyPayments(app.db, await getAgencyId(request), lang);
    });

    agency.post("/payments/:id/cancel", async (request, reply) => {
      const { id } = parse(idParamsSchema, request.params);
      await cancelOwnOrder(app.db, await getAgencyId(request), id);
      return reply.code(204).send();
    });

    agency.get("/stats", async (request) => {
      const { days, lang } = parse(statsQuerySchema, request.query);
      return getAgencyStats(app.db, await getAgencyId(request), days, lang);
    });

    // The whole request body is the file. Only these routes accept one.
    await agency.register(async (uploads) => {
      uploads.removeAllContentTypeParsers();
      uploads.addContentTypeParser(
        [...DOCUMENT_TYPES],
        { parseAs: "buffer", bodyLimit: MAX_DOCUMENT_BYTES },
        (_request, body, done) => done(null, body),
      );
      const uploadLimit = { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } };
      const getFile = (request: FastifyRequest): Buffer => {
        if (!Buffer.isBuffer(request.body)) throw new AppError("FILE_INVALID");
        return request.body;
      };

      uploads.post("/documents", uploadLimit, async (request, reply) => {
        const agencyId = await getAgencyId(request);
        await replaceAgencyFile(app.db, agencyId, "LICENSE", getFile(request), limits);
        return reply.code(204).send();
      });

      uploads.post("/logo", uploadLimit, async (request, reply) => {
        const agencyId = await getAgencyId(request);
        await replaceAgencyFile(app.db, agencyId, "LOGO", getFile(request), limits);
        return reply.code(204).send();
      });

      uploads.post("/payments/:id/receipt", uploadLimit, async (request, reply) => {
        const { id } = parse(idParamsSchema, request.params);
        await saveReceipt(app.db, await getAgencyId(request), id, getFile(request));
        return reply.code(204).send();
      });
    });
  });
};
