import path from "node:path";

import type { WebpackOverrideFn } from "@remotion/bundler";

/**
 * Settings for rendering and for the Studio. They take this package's folder, because Remotion
 * loads remotion.config.ts in a way that has no `import.meta`.
 */
export function getBundlerOptions(videoRoot: string) {
  const webRoot = path.resolve(videoRoot, "../web");

  const webpackOverride: WebpackOverrideFn = (config) => ({
    ...config,
    module: {
      ...config.module,
      // Puts the fonts in the code. As separate files, their addresses are wrong in the Studio,
      // because its pages are not at "/".
      rules: [
        { test: /\.woff2$/, type: "asset/inline" },
        ...(config.module?.rules ?? []).map((rule) =>
          rule &&
          typeof rule === "object" &&
          rule.test instanceof RegExp &&
          rule.test.test("a.woff2")
            ? { ...rule, exclude: /\.woff2$/ }
            : rule,
        ),
      ],
    },
    // "~" is the website's code, as in tsconfig.json.
    resolve: {
      ...config.resolve,
      alias: { ...config.resolve?.alias, "~": path.join(webRoot, "app") },
    },
  });

  // The website's public files have its self-hosted flags.
  return { publicDir: path.join(webRoot, "public"), webpackOverride };
}
