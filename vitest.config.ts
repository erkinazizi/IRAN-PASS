import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "shared", root: "./packages/shared" } },
      { test: { name: "api", root: "./apps/api" } },
      {
        resolve: { alias: { "~": new URL("./apps/web/app", import.meta.url).pathname } },
        // Playwright runs e2e/*.spec.ts.
        test: { name: "web", root: "./apps/web", include: ["test/**/*.test.{ts,tsx}"] },
      },
      {
        // The video uses the website's code.
        resolve: { alias: { "~": new URL("./apps/web/app", import.meta.url).pathname } },
        test: { name: "video", root: "./apps/video" },
      },
    ],
  },
});
