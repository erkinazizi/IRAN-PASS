/**
 * The whole site for the Playwright tests (see apps/web/playwright.config.ts): the built website
 * and the API at one address, as in production. It uses a new database, which it deletes at the
 * end, and its emails never leave this machine.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer, request as sendRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";

import { visaExportResponseSchema } from "@iran-pass/shared";
import { z } from "zod";

import { buildApp } from "../src/app";
import { loadConfig } from "../src/config";
import { snapshots, sponsorships, visaEntries } from "../src/db/schema";
import { seedCountries } from "../src/db/seed";
import { saveAdmin } from "../src/services/auth";
import { startMailServer } from "./mail-server";
import { createTestDatabase } from "./test-database";

const env = z
  .object({
    E2E_PORT: z.coerce.number(),
    E2E_WEB_PORT: z.coerce.number(),
    E2E_TOKEN: z.string(),
    E2E_ADMIN_EMAIL: z.string(),
    E2E_ADMIN_PASSWORD: z.string(),
  })
  .parse(process.env);
const origin = `http://localhost:${env.E2E_PORT}`;
const webDirectory = fileURLToPath(new URL("../../web", import.meta.url));

const testDb = await createTestDatabase();
const mail = await startMailServer();

let app: Awaited<ReturnType<typeof buildApp>> | undefined;
const stopWeb: (() => void)[] = [];
let isStopping = false;
async function stop(exitCode: number) {
  if (isStopping) return;
  isStopping = true;
  for (const stopOne of stopWeb) stopOne();
  await app?.close();
  mail.close();
  await testDb.drop();
  process.exit(exitCode);
}
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => void stop(0));

/** The same made-up data as the build, so the map and the pages agree. */
async function saveVisaData() {
  const file = `${webDirectory}/build/site-data.json`;
  const { snapshot, countries } = visaExportResponseSchema.parse(
    JSON.parse(readFileSync(file, "utf8")),
  );
  const [saved] = await testDb.db
    .insert(snapshots)
    .values({ ...snapshot, status: "PUBLISHED", publishedAt: new Date(snapshot.publishedAt) })
    .returning();
  if (!saved) throw new Error("The snapshot was not saved");
  await testDb.db.insert(visaEntries).values(
    countries.map(({ iso2, status, maxStayDays }) => ({
      snapshotId: saved.id,
      countryIso2: iso2,
      status,
      maxStayDays,
    })),
  );
}

async function start() {
  await seedCountries(testDb.db);
  await saveVisaData();
  await saveAdmin(testDb.db, env.E2E_ADMIN_EMAIL, env.E2E_ADMIN_PASSWORD);

  app = await buildApp(
    loadConfig({
      NODE_ENV: "test",
      LOG_LEVEL: "warn",
      DATABASE_URL: testDb.url,
      WEB_ORIGIN: origin,
      TRUST_PROXY: "127.0.0.1",
      SYNC_TOKEN: env.E2E_TOKEN,
      SMTP_URL: mail.url,
      MAIL_FROM: "IRAN-PASS <noreply@example.com>",
    }),
  );
  await app.listen({ host: "127.0.0.1", port: 0 });
  const apiPort = (app.server.address() as AddressInfo).port;

  const web = spawn("node_modules/.bin/react-router-serve", ["build/server/index.js"], {
    cwd: webDirectory,
    stdio: "inherit",
    env: {
      ...process.env,
      NODE_ENV: "production",
      HOST: "127.0.0.1",
      PORT: String(env.E2E_WEB_PORT),
      SITE_DATA_SOURCE: "build/site-data.json",
    },
  });
  stopWeb.push(() => web.kill());
  web.on("exit", () => void stop(1));

  const proxy = createServer((request, response) => {
    const { url = "/", method, headers, socket } = request;
    // Only this test server has these two, never the API itself.
    if (url === "/test/emails") {
      response.end(JSON.stringify(mail.emails));
      return;
    }
    if (url.startsWith("/test/end-in-days/")) {
      // Moves the end of every sponsorship, instead of waiting for a month.
      const endsAt = new Date(Date.now() + Number(url.split("/").pop()) * 24 * 60 * 60 * 1000);
      const startsAt = new Date(endsAt.getTime() - 30 * 24 * 60 * 60 * 1000);
      testDb.db
        .update(sponsorships)
        .set({ startsAt, endsAt })
        .then(() => response.writeHead(204).end())
        .catch((error: unknown) => {
          console.error(error);
          response.writeHead(500).end();
        });
      return;
    }

    const isApi = url.startsWith("/api/") || url.startsWith("/go/");
    const forwarded = sendRequest(
      {
        host: "127.0.0.1",
        port: isApi ? apiPort : env.E2E_WEB_PORT,
        path: url,
        method,
        headers: { ...headers, "x-forwarded-for": socket.remoteAddress },
      },
      (answer) => {
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
      },
    );
    // Also while the web server is still starting.
    forwarded.on("error", () => response.writeHead(502).end());
    request.pipe(forwarded);
  });
  stopWeb.push(() => void proxy.close());
  proxy.listen(env.E2E_PORT, "localhost");
}

try {
  await start();
} catch (error) {
  console.error(error);
  await stop(1);
}
