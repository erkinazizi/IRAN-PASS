import fp from "fastify-plugin";

import { createDatabase, type Database } from "../db/client";

declare module "fastify" {
  interface FastifyInstance {
    db: Database;
  }
}

export const dbPlugin = fp<{ url: string }>(async (app, { url }) => {
  const { db, close } = createDatabase(url);
  app.decorate("db", db);
  app.addHook("onClose", close);
});
