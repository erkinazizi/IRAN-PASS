import {
  countryParamsSchema,
  idParamsSchema,
  markPaidRequestSchema,
  updateCountrySlotsRequestSchema,
  updatePaymentInstructionsRequestSchema,
  updatePricesRequestSchema,
  verifyAgencyRequestSchema,
} from "@iran-pass/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";

import { listAgencies, rejectAgency, suspendAgency, verifyAgency } from "../../services/agencies";
import {
  cancelSponsorship,
  closeOpenPayment,
  listAllPayments,
  listAllSponsorships,
  recordRefund,
  settlePayment,
} from "../../services/orders";
import {
  getSponsorSettings,
  replacePrices,
  savePaymentInstructions,
  updateCountrySlots,
} from "../../services/sponsor-settings";
import { listOpenReports, resolveReport } from "../../services/tracking";
import { parse } from "../parse";

interface SponsorAdminRoutesOptions {
  getAdminId: (request: FastifyRequest) => number;
}

/** Agencies, payments, slots and prices. Registered inside the routes that need an admin login. */
export const sponsorAdminRoutes: FastifyPluginAsync<SponsorAdminRoutesOptions> = async (
  app,
  { getAdminId },
) => {
  const getId = (request: FastifyRequest) => parse(idParamsSchema, request.params).id;

  app.get("/agencies", async () => listAgencies(app.db));

  app.post("/agencies/:id/verify", async (request, reply) => {
    const { revision } = parse(verifyAgencyRequestSchema, request.body);
    await verifyAgency(app.db, getId(request), revision);
    return reply.code(204).send();
  });

  app.post("/agencies/:id/reject", async (request, reply) => {
    await rejectAgency(app.db, getId(request));
    return reply.code(204).send();
  });

  app.post("/agencies/:id/suspend", async (request, reply) => {
    await suspendAgency(app.db, getId(request));
    return reply.code(204).send();
  });

  app.get("/sponsorships", async () => listAllSponsorships(app.db));

  app.post("/sponsorships/:id/cancel", async (request, reply) => {
    await cancelSponsorship(app.db, getId(request));
    return reply.code(204).send();
  });

  app.get("/payments", async () => listAllPayments(app.db));

  app.post("/payments/:id/mark-paid", async (request, reply) => {
    const { reference } = parse(markPaidRequestSchema, request.body);
    const decidedBy = getAdminId(request);
    await settlePayment(app.db, getId(request), { decidedBy, gatewayRef: reference });
    return reply.code(204).send();
  });

  app.post("/payments/:id/reject", async (request, reply) => {
    await closeOpenPayment(app.db, getId(request), { decidedBy: getAdminId(request) });
    return reply.code(204).send();
  });

  app.post("/payments/:id/refund", async (request, reply) => {
    await recordRefund(app.db, getId(request), getAdminId(request));
    return reply.code(204).send();
  });

  app.get("/sponsor-settings", async () => getSponsorSettings(app.db));

  app.put("/sponsor-settings/prices", async (request, reply) => {
    await replacePrices(app.db, parse(updatePricesRequestSchema, request.body).prices);
    return reply.code(204).send();
  });

  app.put("/sponsor-settings/instructions", async (request, reply) => {
    const values = parse(updatePaymentInstructionsRequestSchema, request.body);
    await savePaymentInstructions(app.db, values);
    return reply.code(204).send();
  });

  app.patch("/countries/:iso2", async (request, reply) => {
    const { iso2 } = parse(countryParamsSchema, request.params);
    await updateCountrySlots(app.db, iso2, parse(updateCountrySlotsRequestSchema, request.body));
    return reply.code(204).send();
  });

  app.get("/reports", async () => listOpenReports(app.db));

  app.post("/reports/:id/resolve", async (request, reply) => {
    await resolveReport(app.db, getId(request), getAdminId(request));
    return reply.code(204).send();
  });
};
