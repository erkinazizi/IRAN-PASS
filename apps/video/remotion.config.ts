import { Config } from "@remotion/cli/config";

import { getBundlerOptions } from "./bundler";

// Only for "pnpm video:studio", which runs in this folder. scripts/render.ts does not use this file.
const { publicDir, webpackOverride } = getBundlerOptions(process.cwd());
Config.setPublicDir(publicDir);
Config.overrideWebpackConfig(webpackOverride);
