import cookie from "@fastify/cookie";
import {
  type AdminUser,
  idParamsSchema,
  loginRequestSchema,
  updateEntryRequestSchema,
  updateSnapshotRequestSchema,
} from "@iran-pass/shared";
import type { FastifyPluginAsync, FastifyRequest } from "fastify";

import {
  AdminError,
  discardSnapshot,
  getSnapshotDetail,
  listSnapshots,
  publishSnapshot,
  updateEntry,
  updateSnapshot,
} from "../../services/admin-snapshots";
import { findAdmin, logIn, logOut, SESSION_SECONDS } from "../../services/auth";
import { type RebuildWebhook, triggerRebuild } from "../../services/rebuild";
import { parse } from "../parse";

interface AdminRoutesOptions {
  webOrigin: string;
  webhook: RebuildWebhook | null;
}

const admins = new WeakMap<FastifyRequest, AdminUser>();

/** Set by the authentication hook, so it exists in every protected route. */
function getAdmin(request: FastifyRequest): AdminUser {
  const admin = admins.get(request);
  if (!admin) throw new Error("This route is missing the authentication hook");
  return admin;
}

export const adminRoutes: FastifyPluginAsync<AdminRoutesOptions> = async (
  app,
  { webOrigin, webhook },
) => {
  // Production always uses https. Browsers accept the "__Host-" prefix only for secure cookies
  // that no other subdomain can set.
  const secure = webOrigin.startsWith("https:");
  const cookieName = secure ? "__Host-admin" : "admin";
  const cookieOptions = { path: "/", httpOnly: true, sameSite: "strict", secure } as const;

  await app.register(cookie);

  app.addHook("onRequest", async (request, reply) => {
    reply.header("cache-control", "no-store");
    // SameSite does not cover other subdomains. Browsers always send Origin with these methods.
    if (request.method !== "GET" && request.headers.origin !== webOrigin) {
      return reply
        .code(403)
        .send({ statusCode: 403, error: "Forbidden", message: "Invalid origin" });
    }
  });

  app.post(
    "/login",
    // Each attempt is also slow and uses a lot of memory on purpose (see passwords.ts).
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const { email, password } = parse(loginRequestSchema, request.body);
      const session = await logIn(app.db, email, password);
      if (!session) {
        return reply.code(401).send({
          statusCode: 401,
          error: "Unauthorized",
          message: "Wrong email or password",
        });
      }
      return reply
        .setCookie(cookieName, session.token, { ...cookieOptions, maxAge: SESSION_SECONDS })
        .send(session.user);
    },
  );

  await app.register(async (admin) => {
    admin.addHook("onRequest", async (request, reply) => {
      const token = request.cookies[cookieName];
      const user = token ? await findAdmin(app.db, token) : null;
      if (!user) {
        return reply
          .code(401)
          .send({ statusCode: 401, error: "Unauthorized", message: "Please log in" });
      }
      admins.set(request, user);
    });

    admin.setErrorHandler((error, _request, reply) => {
      if (!(error instanceof AdminError)) throw error;
      const { statusCode, code } = error;
      return reply.code(statusCode).send({ statusCode, code, error: code, message: code });
    });

    const rebuild = (request: FastifyRequest) =>
      triggerRebuild(webhook, (reason) =>
        request.log.error(`The rebuild webhook failed: ${reason}`),
      );

    admin.get("/me", async (request) => getAdmin(request));

    admin.post("/logout", async (request, reply) => {
      await logOut(app.db, request.cookies[cookieName] ?? "");
      return reply.clearCookie(cookieName, cookieOptions).code(204).send();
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
      await updateEntry(app.db, id, values, getAdmin(request).id);
      return reply.code(204).send();
    });

    admin.post("/snapshots/:id/discard", async (request, reply) => {
      await discardSnapshot(app.db, parse(idParamsSchema, request.params).id);
      return reply.code(204).send();
    });

    admin.post("/snapshots/:id/publish", async (request) => {
      const { id } = parse(idParamsSchema, request.params);
      const publishedAt = await publishSnapshot(app.db, id, getAdmin(request).id);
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
