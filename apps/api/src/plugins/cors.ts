import cors from "@fastify/cors";
import fp from "fastify-plugin";

export const corsPlugin = fp<{ origin: string }>(async (app, { origin }) => {
  await app.register(cors, {
    origin: [origin],
    // Admin pages send their session cookie and edit with PATCH.
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PATCH"],
  });
});
