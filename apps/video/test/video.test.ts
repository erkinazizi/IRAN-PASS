import {
  type Locale,
  type VisaExportChanges,
  type VisaExportResponse,
  visaExportResponseSchema,
} from "@iran-pass/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import siteDataFixture from "../../web/test/fixtures/site-data.json";
import {
  buildVideoProps,
  DURATION_SECONDS,
  findChanges,
  MAX_ITEMS,
  paginate,
  videoPropsSchema,
} from "../src/data";
import { buildPost, MAX_LENGTH, sendPost } from "../src/telegram";

const PERSIAN = /\p{Script=Arabic}/u;
const SITE = "https://example.com";
const siteData = visaExportResponseSchema.parse(siteDataFixture);
const [newest] = siteData.changes;

const makeItem = (number: number): VisaExportChanges["items"][number] => ({
  iso2: `A${String.fromCharCode(65 + number)}`,
  slug: `country-${number}`,
  nameFa: "کشور آزمایشی",
  nameEn: `Country ${number}`,
  before: { status: "VISA_REQUIRED", maxStayDays: null },
  after: { status: "VISA_FREE", maxStayDays: 30 },
});

const withItems = (count: number): VisaExportResponse => ({
  ...siteData,
  changes: [{ ...newest!, items: Array.from({ length: count }, (_, index) => makeItem(index)) }],
});

describe("the video's data", () => {
  it("is in one language, with that language's calendar", () => {
    const fa = buildVideoProps(siteData, "fa", `${SITE}/`);
    expect(fa).toMatchObject({ lang: "fa", period: "1405-09-2", siteHost: "example.com" });
    expect(fa.items.map(({ name }) => name)).toEqual(["گرجستان", "لیبی"]);
    const en = buildVideoProps(siteData, "en", null);
    expect(en).toMatchObject({ lang: "en", period: "2026-12", siteHost: null, moreCount: 0 });
    expect(JSON.stringify(en)).not.toMatch(PERSIAN);
    for (const props of [fa, en]) expect(videoPropsSchema.parse(props)).toEqual(props);
  });

  it("can be for an older month, in either calendar", () => {
    for (const period of ["1405-09-2", "2026-12"]) {
      expect(findChanges(siteData, "en", period).slug).toBe("2026-12");
    }
  });

  it("never exists without real changes", () => {
    const build = (changes: VisaExportChanges[], period?: string) =>
      buildVideoProps({ ...siteData, changes }, "en", null, period);
    expect(() => build([])).toThrow("No changes have been published yet");
    expect(() => build(siteData.changes, "2020-01")).toThrow("No changes were published");
    expect(() => build(siteData.changes, "2026-11")).toThrow("Nothing changed in 2026-11");
    // A quiet month must not repeat the changes of the one before.
    expect(() => build([{ ...newest!, items: [] }, newest!])).toThrow("Nothing changed");
  });

  it("counts the changes that do not fit", () => {
    const { items, moreCount } = buildVideoProps(withItems(10), "en", null);
    expect([items.length, moreCount]).toEqual([MAX_ITEMS, 10 - MAX_ITEMS]);
  });

  it.each([
    [1, [1]],
    [3, [3]],
    [4, [2, 2]],
    [5, [3, 2]],
    [6, [3, 3]],
  ])("shows %i changes as %j, in 15 seconds", (count, sizes) => {
    const { items } = buildVideoProps(withItems(count), "en", null);
    const pages = paginate(items);
    expect(pages.map((page) => page.length)).toEqual(sizes);
    expect(pages.flat()).toEqual(items);
    expect(DURATION_SECONDS).toBe(15);
  });
});

describe("the Telegram post", () => {
  const post = (lang: Locale, data = siteData, maxLength = MAX_LENGTH.message) =>
    buildPost(lang, findChanges(data, lang), SITE, maxLength);

  it("has the changes, a link and a warning, in one language", () => {
    expect(post("en")).toBe(
      [
        "Visa changes for Iranian passport holders: December 2026",
        "• Georgia: E-visa → Visa-free (45 days)\n• Libya: Not listed → Entry not allowed",
        "All changes: https://example.com/en/changes/2026-12/",
        "This is only a guide. Check with the embassy before you travel.",
      ].join("\n\n"),
    );
    const fa = post("fa");
    expect(fa).toContain("آذر ۱۴۰۵ (۲)");
    expect(fa).toContain("خلاصه‌ی آزمایشی");
    expect(fa).toContain("بدون ویزا، ۴۵ روز");
    expect(fa).toContain("https://example.com/fa/changes/1405-09-2/");
  });

  it("has no link without a site address", () => {
    expect(buildPost("en", findChanges(siteData, "en"), null, 4096)).not.toContain("http");
  });

  it.each(["fa", "en"] as const)("fits without losing the warning or link (%s)", (lang) => {
    for (const maxLength of Object.values(MAX_LENGTH)) {
      const data = withItems(198);
      data.changes[0]!.summaryFa = "متن ".repeat(1500);
      data.changes[0]!.summaryEn = "Text ".repeat(1000);
      const text = post(lang, data, maxLength);
      expect(text.length).toBeLessThanOrEqual(maxLength);
      expect(text).toContain(`${SITE}/${lang}/changes/`);
      expect(text).toMatch(lang === "fa" ? /\+ [۰-۹]+ تغییر دیگر/ : /\+ \d+ more changes/);
      expect(text).toMatch(lang === "fa" ? /سفارت استعلام کنید\.$/ : /before you travel\.$/);
    }
  });
});

describe("posting to Telegram", () => {
  const target = { token: "123:secret", chatId: "@channel" };
  const fetchMock = vi.fn<typeof fetch>();
  const video = {
    data: new Uint8Array([1, 2, 3]),
    fileName: "video.mp4",
    width: 1080,
    height: 1920,
    duration: 15,
  };

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("sends text, or a video with a caption", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockImplementation(async () =>
      Response.json({ ok: true, result: { message_id: 7 } }),
    );
    expect(await sendPost(target, "Text", null)).toBe(7);
    expect(await sendPost(target, "Text", video)).toBe(7);

    const [[textUrl, textRequest], [videoUrl, videoRequest]] = fetchMock.mock.calls as [
      [string, RequestInit],
      [string, RequestInit],
    ];
    expect(textUrl).toBe("https://api.telegram.org/bot123:secret/sendMessage");
    expect(Object.fromEntries(textRequest.body as FormData)).toEqual({
      chat_id: "@channel",
      text: "Text",
    });
    expect(videoUrl).toMatch(/\/sendVideo$/);
    const form = videoRequest.body as FormData;
    expect(form.get("caption")).toBe("Text");
    expect((form.get("video") as File).size).toBe(3);
  });

  it("never repeats a post by itself, or shows the token in an error", async () => {
    vi.stubGlobal("fetch", fetchMock);
    const getError = () =>
      sendPost(target, "Text", null).then(
        () => "",
        (error: Error) => `${error.message} ${String(error.cause)}`,
      );

    fetchMock.mockRejectedValueOnce(new Error(`Could not reach ${target.token}`));
    const lost = await getError();
    expect(lost).toContain("Check the channel");
    fetchMock.mockResolvedValueOnce(
      Response.json({ ok: false, description: `Bad token ${target.token}` }, { status: 401 }),
    );
    const refused = await getError();
    expect(refused).toContain("HTTP 401");
    fetchMock.mockResolvedValueOnce(new Response("not json", { status: 502 }));
    expect(await getError()).toContain("HTTP 502");

    expect(lost + refused).not.toContain("secret");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
