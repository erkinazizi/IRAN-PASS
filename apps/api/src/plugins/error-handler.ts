import type { FastifyError } from "fastify";
import fp from "fastify-plugin";

import { AppError } from "../services/errors";

/** Database errors include the SQL text, so server errors are logged but never sent out. */
export const errorHandlerPlugin = fp(async (app) => {
  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error instanceof AppError) {
      const { statusCode, code } = error;
      return reply.code(statusCode).send({ statusCode, code, error: code, message: code });
    }
    if ((error.statusCode ?? 500) < 500) return reply.send(error);

    request.log.error(error);
    const message = "Internal Server Error";
    return reply.code(500).send({ statusCode: 500, error: message, message });
  });
});
