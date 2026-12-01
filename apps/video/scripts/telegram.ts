/**
 * Shows the Telegram post of the newest published changes. It only posts with --send:
 *   pnpm video:telegram --lang fa [--period 1405-09] [--video] [--send]
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { parseArgs } from "node:util";

import { DURATION_SECONDS, findChanges, VIDEO_SIZE, VideoDataError } from "../src/data";
import { buildPost, MAX_LENGTH, MAX_VIDEO_BYTES, sendPost } from "../src/telegram";
import { getOutputPath, loadData, parseLanguages, run } from "./common";

await run(async () => {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((argument) => argument !== "--"),
    options: {
      lang: { type: "string" },
      period: { type: "string" },
      video: { type: "boolean", default: false },
      send: { type: "boolean", default: false },
    },
  });
  const [lang] = parseLanguages(values.lang);
  // One post at a time, so that a problem can never leave only half of the posts public.
  if (!lang || values.lang === undefined) throw new VideoDataError("Add --lang fa or --lang en.");

  const { siteData, siteUrl } = await loadData();
  const page = findChanges(siteData, lang, values.period);
  const maxLength = values.video ? MAX_LENGTH.caption : MAX_LENGTH.message;
  const text = buildPost(lang, page, siteUrl, maxLength);

  const videoPath = values.video ? getOutputPath(page.slug, lang, "mp4") : null;
  if (videoPath) {
    if (!existsSync(videoPath)) {
      throw new VideoDataError(`Render the video first. There is no ${videoPath}`);
    }
    const { mtime, size } = statSync(videoPath);
    if (mtime < new Date(page.publishedAt)) {
      throw new VideoDataError("The video is older than the published data. Render it again.");
    }
    if (size > MAX_VIDEO_BYTES) throw new VideoDataError("The video is too big for Telegram.");
  }

  console.log(text);
  if (videoPath) console.log(`\nVideo: ${videoPath}`);
  if (!values.send) {
    console.log("\nNothing was posted. Check the text, and then add --send to post it.");
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const name = lang === "fa" ? "TELEGRAM_CHAT_ID_FA" : "TELEGRAM_CHAT_ID_EN";
  const chatId = process.env[name];
  if (!token || !chatId) {
    throw new VideoDataError(`Set TELEGRAM_BOT_TOKEN and ${name} in apps/video/.env first.`);
  }
  const messageId = await sendPost(
    { token, chatId },
    text,
    videoPath
      ? {
          data: new Uint8Array(readFileSync(videoPath)),
          fileName: `${page.slug}-${lang}.mp4`,
          ...VIDEO_SIZE,
          duration: DURATION_SECONDS,
        }
      : null,
  );
  console.log(`\nPosted to Telegram (message ${messageId}).`);
});
