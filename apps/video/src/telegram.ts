import type { Locale } from "@iran-pass/shared";
import { z } from "zod";

import type { ChangesPageData } from "~/lib/changes-pages.server";
import { formatNumber, formatPeriod } from "~/i18n/format";
import { absoluteUrl, changesPath } from "~/lib/site-paths";

import { describeStatus, describeStay, getVideoText } from "./text";

/** Telegram's limits for a message, and for the text below a video. */
export const MAX_LENGTH = { message: 4096, caption: 1024 };
/** Telegram's limit for files that bots send. */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const TIMEOUT_MS = 120_000;

type Change = ChangesPageData["items"][number];

function describeState(locale: Locale, state: Change["before"]): string {
  const status = describeStatus(locale, state);
  const stay = describeStay(locale, state);
  return stay ? getVideoText(locale)("post.state", { status, stay }) : status;
}

/**
 * The post, as plain text. If it is too long, it has fewer changes and says how many are left. The
 * warning and the link are never cut off.
 */
export function buildPost(
  locale: Locale,
  page: Pick<ChangesPageData, "slug" | "summary" | "items">,
  siteUrl: string | null,
  maxLength: number,
): string {
  const t = getVideoText(locale);
  const lines = page.items.map(({ name, before, after }) =>
    t("post.item", {
      name,
      before: describeState(locale, before),
      after: describeState(locale, after),
    }),
  );

  function build(count: number, summary: string | null): string {
    const left = lines.length - count;
    const list = lines.slice(0, count).map((line) => `• ${line}`);
    if (left > 0) list.push(t("more", { count: left, formatted: formatNumber(locale, left) }));
    return [
      t("post.title", { period: formatPeriod(locale, page.slug) }),
      summary,
      list.join("\n"),
      siteUrl && t("post.link", { url: absoluteUrl(changesPath(locale, page.slug), siteUrl) }),
      t("disclaimer"),
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  // The changes matter more than a long summary, which is on the website.
  for (const summary of [page.summary, null]) {
    for (let count = lines.length; count > 0; count -= 1) {
      const text = build(count, summary);
      if (text.length <= maxLength) return text;
    }
  }
  throw new Error("The post is too long for Telegram");
}

export interface TelegramTarget {
  token: string;
  /** "@channel", or a channel's number. */
  chatId: string;
}

export interface TelegramVideo {
  data: Uint8Array<ArrayBuffer>;
  fileName: string;
  width: number;
  height: number;
  duration: number;
}

const responseSchema = z.object({
  ok: z.boolean(),
  description: z.string().optional(),
  result: z.object({ message_id: z.number() }).optional(),
});

/**
 * Posts once and never tries again by itself: after a lost answer, nobody knows whether the post is
 * already public. The address contains the token, so errors never include it.
 */
export async function sendPost(
  { token, chatId }: TelegramTarget,
  text: string,
  video: TelegramVideo | null,
): Promise<number> {
  const form = new FormData();
  form.set("chat_id", chatId);
  if (video) {
    form.set("caption", text);
    form.set("width", String(video.width));
    form.set("height", String(video.height));
    form.set("duration", String(video.duration));
    form.set("supports_streaming", "true");
    form.set("video", new Blob([video.data], { type: "video/mp4" }), video.fileName);
  } else {
    form.set("text", text);
  }

  const method = video ? "sendVideo" : "sendMessage";
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      body: form,
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error(
      "Telegram did not answer. Check the channel before you try again: the post may be there.",
    );
  }

  const answer = responseSchema.safeParse(await response.json().catch(() => null));
  if (!response.ok || !answer.data?.ok || !answer.data.result) {
    const reason = (answer.data?.description ?? "unknown error").replaceAll(token, "***");
    throw new Error(`Telegram refused the post (HTTP ${response.status}): ${reason}`);
  }
  return answer.data.result.message_id;
}
