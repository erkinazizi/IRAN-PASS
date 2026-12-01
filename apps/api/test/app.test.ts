import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";

const WEB_ORIGIN = "http://localhost:5173";

describe("api", () => {
  let app: FastifyInstance;
  let logs: string[];

  beforeEach(async () => {
    logs = [];
    app = await buildApp(loadConfig({ NODE_ENV: "test", WEB_ORIGIN }), {
      write: (line) => logs.push(line),
    });
  });

  afterEach(async () => {
    await app.close();
  });

  it("reports health", async () => {
    const response = await app.inject({ url: "/api/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("allows only the web origin", async () => {
    const allowed = await app.inject({ url: "/api/health", headers: { origin: WEB_ORIGIN } });
    expect(allowed.headers["access-control-allow-origin"]).toBe(WEB_ORIGIN);

    const denied = await app.inject({
      url: "/api/health",
      headers: { origin: "https://evil.example" },
    });
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rate-limits each client separately", async () => {
    const request = (remoteAddress: string) => app.inject({ url: "/api/health", remoteAddress });

    for (let i = 0; i < 100; i++) {
      expect((await request("203.0.113.1")).statusCode).toBe(200);
    }
    expect((await request("203.0.113.1")).statusCode).toBe(429);
    expect((await request("203.0.113.2")).statusCode).toBe(200);
  });

  it("never logs client IP addresses", async () => {
    await app.inject({ url: "/api/health", remoteAddress: "203.0.113.7" });
    expect(logs.join("")).toContain("/api/health");
    expect(logs.join("")).not.toContain("203.0.113.7");
  });
});

describe("loadConfig", () => {
  it("applies defaults", () => {
    expect(loadConfig({})).toMatchObject({ API_PORT: 3001, WEB_ORIGIN });
  });

  it("rejects invalid values", () => {
    expect(() => loadConfig({ API_PORT: "not-a-port" })).toThrow(/API_PORT/);
  });
});
