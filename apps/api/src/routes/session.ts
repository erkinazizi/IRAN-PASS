import { loginRequestSchema } from "@iran-pass/shared";
import type { FastifyReply, FastifyRequest } from "fastify";

import type { Database } from "../db/client";
import {
  findUser,
  logIn,
  logOut,
  SESSION_SECONDS,
  type SessionUser,
  type UserRole,
} from "../services/auth";
import { parse } from "./parse";

/** Logins for one role. Each role has its own cookie, so one can never be used as the other. */
export class SessionManager {
  private readonly cookieName: string;
  private readonly cookieOptions;
  private readonly users = new WeakMap<FastifyRequest, SessionUser>();

  constructor(
    private readonly db: Database,
    private readonly role: UserRole,
    name: string,
    private readonly webOrigin: string,
  ) {
    // Production always uses https. Browsers accept the "__Host-" prefix only for secure cookies
    // that no other subdomain can set.
    const secure = webOrigin.startsWith("https:");
    this.cookieName = secure ? `__Host-${name}` : name;
    this.cookieOptions = { path: "/", httpOnly: true, sameSite: "strict", secure } as const;
  }

  /** A hook for every route that uses sessions. */
  checkOrigin = async (request: FastifyRequest, reply: FastifyReply) => {
    reply.header("cache-control", "no-store");
    // SameSite does not cover other subdomains. Browsers always send Origin with these methods.
    const isRead = request.method === "GET" || request.method === "HEAD";
    if (!isRead && request.headers.origin !== this.webOrigin) {
      return reply
        .code(403)
        .send({ statusCode: 403, error: "Forbidden", message: "Invalid origin" });
    }
  };

  /** A hook for routes that need a login. */
  requireUser = async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await this.findUser(request);
    if (!user) {
      return reply
        .code(401)
        .send({ statusCode: 401, error: "Unauthorized", message: "Please log in" });
    }
    this.users.set(request, user);
  };

  /** Set by `requireUser`, so it exists in every route that has that hook. */
  getUser(request: FastifyRequest): SessionUser {
    const user = this.users.get(request);
    if (!user) throw new Error("This route is missing the authentication hook");
    return user;
  }

  /** For routes that also work without a login. */
  async findUser(request: FastifyRequest): Promise<SessionUser | null> {
    const token = request.cookies[this.cookieName];
    return token ? findUser(this.db, this.role, token) : null;
  }

  /** Logs the browser in with a new session. */
  setToken(reply: FastifyReply, token: string): FastifyReply {
    return reply.setCookie(this.cookieName, token, {
      ...this.cookieOptions,
      maxAge: SESSION_SECONDS,
    });
  }

  /** Route handlers */

  logIn = async (request: FastifyRequest, reply: FastifyReply) => {
    const { email, password } = parse(loginRequestSchema, request.body);
    const session = await logIn(this.db, this.role, email, password);
    if (!session) {
      return reply
        .code(401)
        .send({ statusCode: 401, error: "Unauthorized", message: "Wrong email or password" });
    }
    return this.setToken(reply, session.token).send(session.user);
  };

  logOut = async (request: FastifyRequest, reply: FastifyReply) => {
    await logOut(this.db, request.cookies[this.cookieName] ?? "");
    return reply.clearCookie(this.cookieName, this.cookieOptions).code(204).send();
  };
}
