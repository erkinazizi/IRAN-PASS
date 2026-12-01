import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "shared", root: "./packages/shared" } },
      { test: { name: "api", root: "./apps/api" } },
      {
        resolve: { alias: { "~": new URL("./apps/web/app", import.meta.url).pathname } },
        test: { name: "web", root: "./apps/web" },
      },
    ],
  },
});
