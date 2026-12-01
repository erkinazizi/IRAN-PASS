import { readFileSync } from "node:fs";
import path from "node:path";

import { VisaStatus, visaExportResponseSchema } from "@iran-pass/shared";
import { loadImage } from "@napi-rs/canvas";
import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { formatPeriod, formatSnapshotYear } from "~/i18n/format";
import { getI18n } from "~/i18n/i18n";
import { STATUS_GROUPS } from "~/lib/categories";
import {
  COMMON_DOCUMENTS,
  describeCountry,
  describeVerification,
  getFaq,
} from "~/lib/country-content";
import { getChangesPage, listChanges } from "~/lib/changes-pages.server";
import { getCoordinates, getCountryGroups, getCountryPage } from "~/lib/country-pages.server";
import { absoluteUrl, countryPath, parseSiteUrl, SHARE_IMAGE_SIZE } from "~/lib/site-paths";

import { checkPage } from "../scripts/check-pages";
import { buildRobots, buildSitemap } from "../scripts/seo-files";
import { drawCountryImage } from "../scripts/share-image";
import destinations from "./fixtures/destinations.json";

const SITE = "https://example.com";
const PERSIAN = /\p{Script=Arabic}/u;
const siteData = visaExportResponseSchema.parse(
  JSON.parse(readFileSync(path.resolve(import.meta.dirname, "fixtures/site-data.json"), "utf8")),
);

function page(locale: "fa" | "en", slug: string) {
  const found = getCountryPage(siteData, locale, slug);
  if (!found) throw new Error(`No page for ${slug}`);
  return found;
}

describe("country page data", () => {
  it("contains one language only, and never falls back to the other", () => {
    expect(page("en", "georgia")).toMatchObject({ name: "Georgia", notes: "Test note <b>&</b>" });
    expect(page("fa", "georgia")).toMatchObject({ name: "گرجستان", notes: "یادداشت آزمایشی" });
    expect(page("en", "turkey").notes).toBeNull();
    for (const { slug } of siteData.countries) {
      expect(JSON.stringify(page("en", slug))).not.toMatch(PERSIAN);
    }
  });

  it("has no page for an unknown slug", () => {
    expect(getCountryPage(siteData, "en", "nowhere")).toBeNull();
  });

  it("finds the nearest countries with a similar status", () => {
    expect(page("en", "georgia").similar.map(({ slug }) => slug)).toEqual(["armenia", "turkey"]);
    // E-visa and ETA are one group.
    expect(page("en", "singapore").similar.map(({ slug }) => slug)).toEqual(["sri-lanka"]);
    expect(page("en", "kosovo").similar).toHaveLength(1);
    expect(page("en", "libya").similar).toEqual([]);
    expect(page("en", "malta").similar).toEqual([]);
  });

  it("knows where every destination is", () => {
    expect(destinations.filter((country) => !getCoordinates(country))).toEqual([]);
  });

  it("lists every country once, by group and then by name", () => {
    const groups = getCountryGroups(siteData, "en", STATUS_GROUPS);
    expect(groups.map(({ group }) => group)).toEqual([...STATUS_GROUPS]);
    expect(groups[0]?.countries.map(({ name }) => name)).toEqual(["Armenia", "Georgia", "Türkiye"]);
    expect(groups.flatMap(({ countries }) => countries)).toHaveLength(siteData.countries.length);
  });
});

describe("country page text", () => {
  it.each(["fa", "en"] as const)("says when data was not verified (%s)", (locale) => {
    const { t } = getI18n(locale);
    const armenia = page(locale, "armenia");
    const short = t("country.unverifiedShort");
    const full = t("country.unverified");
    expect(describeVerification(t, locale, armenia)).toBe(full);

    const description = describeCountry(t, locale, armenia);
    expect(description).toContain(short);
    // Right after the status, where search results are least likely to cut it off
    expect(description.indexOf(short)).toBeLessThan(
      description.indexOf(t("panel.days", { count: 90, formatted: "" }).trim()),
    );
    const [visa, stay] = getFaq(t, locale, armenia);
    expect(visa?.answer).toContain(full);
    expect(stay?.answer).toContain(full);
  });

  it("gives the date when data was verified", () => {
    const { t } = getI18n("en");
    const georgia = page("en", "georgia");
    expect(describeCountry(t, "en", georgia)).not.toContain(t("country.unverifiedShort"));
    expect(getFaq(t, "en", georgia)[0]?.answer).toContain("Nov 30, 2026");
  });

  it("has text in both languages for every status, without leftover placeholders", () => {
    for (const locale of ["fa", "en"] as const) {
      const { t } = getI18n(locale);
      for (const status of Object.values(VisaStatus)) {
        const country = { ...page(locale, "georgia"), status };
        const text = JSON.stringify([
          describeCountry(t, locale, country),
          getFaq(t, locale, country),
          COMMON_DOCUMENTS[status].map((name) => t(`country.documents.${name}`)),
        ]);
        expect(text).toContain(country.name);
        expect(text).not.toMatch(/\{\{|country\./);
        if (locale === "en") expect(text).not.toMatch(PERSIAN);
      }
    }
  });

  it("only asks how long people can stay if the data says so", () => {
    expect(getFaq(getI18n("en").t, "en", page("en", "armenia"))).toHaveLength(3);
    expect(getFaq(getI18n("en").t, "en", page("en", "kosovo"))).toHaveLength(2);
  });

  it("uses the snapshot's year in each calendar", () => {
    expect(formatSnapshotYear("fa", siteData.snapshot)).toBe("۱۴۰۵");
    expect(formatSnapshotYear("en", siteData.snapshot)).toBe("2026");
  });
});

describe("changes pages", () => {
  it("have one language only, and an address in each calendar", () => {
    const persian = getChangesPage(siteData, "fa", "1405-09-2");
    expect(persian).toMatchObject({
      slug: "1405-09-2",
      summary: "خلاصه‌ی آزمایشی",
      paths: { fa: "/fa/changes/1405-09-2/", en: "/en/changes/2026-12/" },
    });
    // The other calendar finds the same page. It has no English summary, and none is borrowed.
    const english = getChangesPage(siteData, "en", "1405-09-2");
    expect(english).toMatchObject({ slug: "2026-12", summary: null, paths: persian?.paths });
    expect(JSON.stringify(english)).not.toMatch(PERSIAN);
    expect(getChangesPage(siteData, "en", "2026-10")).toBeNull();
  });

  it("are listed newest first", () => {
    expect(listChanges(siteData, "en")).toMatchObject([
      { slug: "2026-12", changeCount: 2 },
      { slug: "2026-11", changeCount: 0 },
    ]);
  });

  it("name every month in both calendars", () => {
    const names = (locale: "fa" | "en", year: number) =>
      Array.from({ length: 12 }, (_, index) =>
        formatPeriod(locale, `${year}-${String(index + 1).padStart(2, "0")}`),
      );
    expect(names("en", 2026)).toEqual(
      Array.from({ length: 12 }, (_, index) =>
        new Date(2026, index, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      ),
    );
    expect(names("fa", 1405)[0]).toBe("فروردین ۱۴۰۵");
    expect(names("fa", 1405)[8]).toBe("آذر ۱۴۰۵");
    expect(new Set(names("fa", 1405)).size).toBe(12);
    expect(formatPeriod("fa", "1405-12-2")).toBe("اسفند ۱۴۰۵ (۲)");
    expect(formatPeriod("en", "2026-12-2")).toBe("December 2026 (2)");
  });
});

describe("site URL", () => {
  it("keeps only the origin, and rejects anything that is not a website", () => {
    expect(parseSiteUrl("https://example.com/path/")).toBe(SITE);
    expect(parseSiteUrl(undefined)).toBeNull();
    expect(parseSiteUrl("")).toBeNull();
    expect(() => parseSiteUrl("ftp://example.com")).toThrow(/VITE_SITE_URL/);
    expect(() => parseSiteUrl("example.com")).toThrow();
  });
});

describe("sitemap and robots.txt", () => {
  it("lists every page in both languages, with links between them", () => {
    const { document } = new JSDOM(buildSitemap(siteData, SITE), {
      contentType: "application/xml",
    }).window;
    const urls = [...document.getElementsByTagName("url")];
    const pages = 4 + siteData.changes.length + siteData.countries.length;
    expect(urls).toHaveLength(pages * 2);

    for (const url of urls) {
      const links = [...url.getElementsByTagName("xhtml:link")];
      const href = (language: string) =>
        links.find((link) => link.getAttribute("hreflang") === language)?.getAttribute("href");
      expect(links).toHaveLength(3);
      expect(href("x-default")).toBe(href("fa"));
      expect([href("fa"), href("en")]).toContain(url.querySelector("loc")?.textContent);
    }
    const text = document.documentElement.textContent;
    expect(text).toContain(`${SITE}/en/country/cote-divoire/`);
    // The same page, in each calendar.
    expect(text).toContain(`${SITE}/fa/changes/1405-09-2/`);
    expect(text).toContain(`${SITE}/en/changes/2026-12/`);
  });

  it("only lets search engines in once there is a real site URL", () => {
    expect(buildRobots(SITE)).toContain(`Sitemap: ${SITE}/sitemap.xml`);
    expect(buildRobots(SITE).match(/Disallow.*/g)).toEqual([
      "Disallow: /admin",
      "Disallow: /go/",
      "Disallow: /fa/agency",
      "Disallow: /en/agency",
    ]);
    expect(buildRobots(null)).toBe("User-agent: *\nDisallow: /\n");
  });
});

describe("share images", () => {
  it.each(["fa", "en"] as const)("are valid for every country (%s)", async (locale) => {
    for (const country of siteData.countries) {
      const { width, height } = await loadImage(await drawCountryImage(locale, country));
      expect({ width, height }).toEqual(SHARE_IMAGE_SIZE);
    }
  });
});

describe("the check of finished pages", () => {
  const { t } = getI18n("en");
  const faq = getFaq(t, "en", page("en", "georgia"));
  const pagePath = (locale: "fa" | "en") => countryPath(locale, "georgia");
  const url = (locale: "fa" | "en") => absoluteUrl(pagePath(locale), SITE);
  const jsonLd = (value: object) =>
    `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
  const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  const valid = `<!DOCTYPE html><html lang="en"><head><title>Georgia</title>
    <meta name="description" content="Visa">
    <meta property="og:image" content="${SITE}/og/en/country/georgia.png">
    <link rel="canonical" href="${url("en")}">
    <link rel="alternate" hreflang="fa" href="${url("fa")}">
    <link rel="alternate" hreflang="en" href="${url("en")}">
    <link rel="alternate" hreflang="x-default" href="${url("fa")}">
    ${jsonLd({ "@type": "BreadcrumbList" })}
    ${jsonLd({
      "@type": "FAQPage",
      mainEntity: faq.map(({ question, answer }) => ({
        name: question,
        acceptedAnswer: { text: answer },
      })),
    })}
    </head><body><main><h1>Georgia</h1><p>Visa-free</p>
    ${faq.map(({ question, answer }) => `<p>${escape(question)}</p><p>${escape(answer)}</p>`).join("")}
    </main></body></html>`;
  const check = (html: string, imageExists = true) =>
    checkPage(
      html,
      { locale: "en", path: pagePath, text: ["Visa-free"], faq },
      SITE,
      () => imageExists,
    );

  it("accepts a correct page", () => {
    expect(check(valid)).toEqual([]);
  });

  it.each([
    ["the wrong language", '<html lang="en"', '<html lang="fa"', "wrong <html lang>"],
    ["a missing heading", "<h1>Georgia</h1>", "", "needs exactly one h1"],
    [
      "a canonical URL without the slash",
      `"canonical" href="${url("en")}"`,
      `"canonical" href="${url("en").slice(0, -1)}"`,
      "wrong canonical URL",
    ],
    ["a missing language link", 'hreflang="fa"', 'hreflang="de"', "wrong hreflang links"],
    [
      "x-default in English",
      `"x-default" href="${url("fa")}"`,
      `"x-default" href="${url("en")}"`,
      "wrong hreflang links",
    ],
    [
      "missing content",
      "<p>Visa-free</p>",
      "<script>'Visa-free'</script>",
      "missing text: Visa-free",
    ],
    [
      "content that needs JavaScript",
      "<h1>",
      `<p>${t("data.loading")}</p><h1>`,
      "shows a loading message without JavaScript",
    ],
    ["Persian text", "<h1>Georgia", "<h1>گرجستان", "Persian text on an English page"],
    ["missing breadcrumbs", '"BreadcrumbList"', '"Other"', "no BreadcrumbList"],
    [
      "a different FAQ",
      '"mainEntity":[',
      '"mainEntity":[{"name":"?","acceptedAnswer":{"text":"!"}},',
      "FAQPage does not match the FAQ",
    ],
  ])("rejects %s", (_, from, to, problem) => {
    expect(valid).toContain(from);
    // The last match, because some of this text is also in the structured data before it.
    const index = valid.lastIndexOf(from);
    const broken = valid.slice(0, index) + to + valid.slice(index + from.length);
    const problems = check(broken);
    expect(problems.some((found) => found.startsWith(problem))).toBe(true);
  });

  it("rejects an FAQ that is only in the structured data", () => {
    const hidden = valid.replace(`<p>${escape(faq[0]!.answer)}</p>`, "");
    expect(check(hidden)).toEqual([`FAQ not visible: ${faq[0]!.question}`]);
  });

  it("rejects a missing share image", () => {
    expect(check(valid, false)).toEqual(["share image does not exist"]);
  });
});

describe("loading the site data", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("rejects errors and invalid data, and tries again after a failure", async () => {
    const { getSiteData, readSiteData } = await import("~/lib/site-data.server");
    vi.stubEnv("SITE_DATA_SOURCE", "https://api.example.com/api/visa/export");
    const fetchMock = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getSiteData()).rejects.toThrow(/status 404/);

    fetchMock.mockImplementation(async () => Response.json({ snapshot: {}, countries: [] }));
    await expect(readSiteData()).rejects.toThrow();

    fetchMock.mockImplementation(async () => Response.json(siteData));
    expect((await getSiteData()).countries).toHaveLength(siteData.countries.length);
    const calls = fetchMock.mock.calls.length;
    await getSiteData();
    expect(fetchMock).toHaveBeenCalledTimes(calls);
  });
});
