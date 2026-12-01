/**
 * Renders the video of the newest published changes, in both languages:
 *   pnpm video:render [--lang fa|en] [--period 1405-09] [--gif]
 */
import { parseArgs } from "node:util";

import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";

import { getBundlerOptions } from "../bundler";
import { buildVideoProps, COMPOSITION_ID } from "../src/data";
import { getOutputPath, loadData, parseLanguages, root, run } from "./common";

await run(async () => {
  const { values } = parseArgs({
    // "pnpm video:render -- --gif" also passes the "--".
    args: process.argv.slice(2).filter((argument) => argument !== "--"),
    options: {
      lang: { type: "string" },
      period: { type: "string" },
      gif: { type: "boolean", default: false },
    },
  });

  // Check everything first: rendering takes a while.
  const { siteData, siteUrl } = await loadData();
  const videos = parseLanguages(values.lang).map((lang) =>
    buildVideoProps(siteData, lang, siteUrl, values.period),
  );

  await ensureBrowser();
  const serveUrl = await bundle({
    entryPoint: `${root}src/index.ts`,
    ...getBundlerOptions(root),
  });

  for (const inputProps of videos) {
    const composition = await selectComposition({ serveUrl, id: COMPOSITION_ID, inputProps });
    const extension = values.gif ? "gif" : "mp4";
    const outputLocation = getOutputPath(inputProps.period, inputProps.lang, extension);
    await renderMedia({
      composition,
      serveUrl,
      inputProps,
      outputLocation,
      muted: true,
      // GIFs are big, so they are smaller, have fewer frames and repeat forever.
      ...(values.gif
        ? { codec: "gif" as const, scale: 0.4, everyNthFrame: 2, numberOfGifLoops: null }
        : { codec: "h264" as const }),
    });
    console.log(`Rendered ${outputLocation}`);
  }
});
