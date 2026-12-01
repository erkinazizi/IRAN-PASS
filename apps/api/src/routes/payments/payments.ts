import { gatewayParamsSchema } from "@iran-pass/shared";
import type { FastifyPluginAsync } from "fastify";

import { AppError } from "../../services/errors";
import { applyPaymentResult } from "../../services/orders";
import type { PaymentGateway } from "../../services/payments/gateway";
import { parse } from "../parse";

interface PaymentRoutesOptions {
  gateways: readonly PaymentGateway[];
}

/** Payment services call this. Each gateway validates its own callbacks. */
export const paymentRoutes: FastifyPluginAsync<PaymentRoutesOptions> = async (
  app,
  { gateways },
) => {
  app.post(
    "/callback/:gateway",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      reply.header("cache-control", "no-store");
      const { gateway: id } = parse(gatewayParamsSchema, request.params);
      const { body, query, headers } = request;
      const gateway = gateways.find((candidate) => candidate.id === id);
      const result = await gateway?.verifyCallback({ body, query, headers });
      if (!gateway || !result) throw new AppError("NOT_FOUND");
      try {
        await applyPaymentResult(app.db, gateway.id, result);
      } catch (error) {
        // The money may have arrived for an order that is closed, so a person has to look at it.
        request.log.error(
          `The result of payment ${result.paymentId} (${gateway.id}) was not saved`,
        );
        throw error;
      }
      return reply.code(204).send();
    },
  );
};
