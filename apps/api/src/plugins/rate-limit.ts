import { createHmac, randomBytes } from "node:crypto";

import rateLimit from "@fastify/rate-limit";
import fp from "fastify-plugin";

/** Default limit for every route; stricter limits can be set per route via `config.rateLimit`. */
export const rateLimitPlugin = fp(async (app) => {
  // Keys are hashed with a random per-process salt so the store never holds raw IP addresses.
  const salt = randomBytes(32);

  await app.register(rateLimit, {
    max: 100,
    timeWindow: "1 minute",
    keyGenerator: (request) => createHmac("sha256", salt).update(request.ip).digest("base64url"),
  });
});
