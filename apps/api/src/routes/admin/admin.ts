import {
  idParamsSchema,
  updateEntryRequestSchema,
  updateSnapshotRequestSchema,
} from "@iran-pass/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";

import {
  discardSnapshot,
  getSnapshotDetail,
  listSnapshots,
  publishSnapshot,
  updateEntry,
  updateSnapshot,
} from "../../services/admin-snapshots";
import { type RebuildWebhook, triggerRebuild } from "../../services/rebuild";
import { parse } from "../parse";
import { SessionManager } from "../session";
import { sponsorAdminRoutes } from "./sponsors";

interface AdminRoutesOptions {
  webOrigin: string;
  webhook: RebuildWebhook | null;
}

export const adminRoutes: FastifyPluginAsync<AdminRoutesOptions> = async (
  app,
  { webOrigin, webhook },
) => {
  const session = new SessionManager(app.db, "ADMIN", "admin", webOrigin);
  app.addHook("onRequest", session.checkOrigin);

  app.post(
    "/login",
    // Each attempt is also slow and uses a lot of memory on purpose (see passwords.ts).
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    session.logIn,
  );

  await app.register(async (admin) => {
    admin.addHook("onRequest", session.requireUser);

    const rebuild = (request: FastifyRequest) =>
      triggerRebuild(webhook, (reason) =>
        request.log.error(`The rebuild webhook failed: ${reason}`),
      );

    admin.get("/me", async (request) => session.getUser(request));

    admin.post("/logout", session.logOut);

    await admin.register(sponsorAdminRoutes, {
      getAdminId: (request) => session.getUser(request).id,
    });

    admin.get("/snapshots", async () => listSnapshots(app.db));

    admin.get("/snapshots/:id", async (request) =>
      getSnapshotDetail(app.db, parse(idParamsSchema, request.params).id),
    );

    admin.patch("/snapshots/:id", async (request, reply) => {
      const { id } = parse(idParamsSchema, request.params);
      await updateSnapshot(app.db, id, parse(updateSnapshotRequestSchema, request.body));
      return reply.code(204).send();
    });

    admin.patch("/entries/:id", async (request, reply) => {
      const { id } = parse(idParamsSchema, request.params);
      const values = parse(updateEntryRequestSchema, request.body);
      await updateEntry(app.db, id, values, session.getUser(request).id);
      return reply.code(204).send();
    });

    admin.post("/snapshots/:id/discard", async (request, reply) => {
      await discardSnapshot(app.db, parse(idParamsSchema, request.params).id);
      return reply.code(204).send();
    });

    admin.post("/snapshots/:id/publish", async (request) => {
      const { id } = parse(idParamsSchema, request.params);
      const publishedAt = await publishSnapshot(app.db, id, session.getUser(request).id);
      // After the transaction, so the build can already read the new data.
      return { publishedAt: publishedAt.toISOString(), rebuild: await rebuild(request) };
    });

    admin.post(
      "/rebuild",
      { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
      async (request) => ({ rebuild: await rebuild(request) }),
    );
  });
};
