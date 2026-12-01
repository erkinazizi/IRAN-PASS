import type { FastifyError } from "fastify";
import fp from "fastify-plugin";

/** Database errors include the SQL text, so server errors are logged but never sent out. */
export const errorHandlerPlugin = fp(async (app) => {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if ((error.statusCode ?? 500) < 500) return reply.send(error);

    request.log.error(error);
    const message = "Internal Server Error";
    return reply.code(500).send({ statusCode: 500, error: message, message });
  });
});
