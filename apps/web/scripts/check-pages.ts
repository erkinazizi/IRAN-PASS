import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { DEFAULT_LOCALE, type Locale, LOCALES, type VisaExportResponse } from "@iran-pass/shared";
import { JSDOM } from "jsdom";

import { formatPeriod } from "../app/i18n/format";
import { getI18n } from "../app/i18n/i18n";
import { describeVerification, getFaq } from "../app/lib/country-content";
import { getCountryPage } from "../app/lib/country-pages.server";
import { getChangesPage } from "../app/lib/changes-pages.server";
import { absoluteUrl, changesPath, countryPath } from "../app/lib/site-paths";
import { listPages } from "./seo-files";

interface ExpectedPage {
  locale: Locale;
  path: (locale: Locale) => string;
  /** Text that must be visible without JavaScript. */
  text?: string[];
  faq?: { question: string; answer: string }[];
}

/** Checks one page as crawlers see it. jsdom does not run scripts unless told to. */
export function checkPage(
  html: string,
  { locale, path: pagePath, text = [], faq }: ExpectedPage,
  siteUrl: string | null,
  imageExists: (pathname: string) => boolean,
): string[] {
  const { document } = new JSDOM(html).window;
  const problems: string[] = [];
  const expect = (ok: boolean, problem: string) => {
    if (!ok) problems.push(problem);
  };
  const url = (target: Locale) => absoluteUrl(pagePath(target), siteUrl);
  const meta = (selector: string) =>
    document.head.querySelector(`meta[${selector}]`)?.getAttribute("content") ?? "";

  // textContent includes these, but visitors cannot see them without JavaScript.
  const visible = document.body.cloneNode(true) as HTMLElement;
  for (const element of visible.querySelectorAll("script, style, template, [hidden]")) {
    element.remove();
  }

  expect(document.documentElement.lang === locale, "wrong <html lang>");
  expect(document.querySelectorAll("h1").length === 1, "needs exactly one h1");
  expect(document.title !== "", "no title");
  expect(meta('name="description"') !== "", "no description");
  // A page that only waits for JavaScript would contain this instead of its content.
  if (faq) {
    expect(
      !visible.textContent.includes(getI18n(locale).t("data.loading")),
      "shows a loading message without JavaScript",
    );
  }

  const canonicals = [...document.head.querySelectorAll('link[rel="canonical"]')];
  expect(
    canonicals.length === 1 && canonicals[0]?.getAttribute("href") === url(locale),
    "wrong canonical URL",
  );
  // Both languages must list the same set, so each page links to the other.
  const alternates = [...document.head.querySelectorAll('link[rel="alternate"][hreflang]')]
    .map((link) => `${link.getAttribute("hreflang")} ${link.getAttribute("href")}`)
    .sort();
  const expected = [
    ...LOCALES.map((target) => `${target} ${url(target)}`),
    `x-default ${url(DEFAULT_LOCALE)}`,
  ].sort();
  expect(alternates.join() === expected.join(), "wrong hreflang links");

  const image = meta('property="og:image"');
  expect(image !== "" && imageExists(new URL(image).pathname), "share image does not exist");

  const main = visible.querySelector("main")?.textContent ?? "";
  for (const part of text) expect(main.includes(part), `missing text: ${part}`);
  if (locale === "en") {
    const head = `${document.title} ${meta('name="description"')}`;
    expect(!/\p{Script=Arabic}/u.test(main + head), "Persian text on an English page");
  }

  if (faq) {
    const blocks = [...document.querySelectorAll('script[type="application/ld+json"]')].map(
      (script): Record<string, unknown> => JSON.parse(script.textContent),
    );
    expect(
      blocks.some((block) => block["@type"] === "BreadcrumbList"),
      "no BreadcrumbList",
    );
    const faqPage = blocks.find((block) => block["@type"] === "FAQPage");
    const structured = (faqPage?.mainEntity ?? []) as {
      name: string;
      acceptedAnswer: { text: string };
    }[];
    expect(
      JSON.stringify(
        structured.map((item) => ({ question: item.name, answer: item.acceptedAnswer.text })),
      ) === JSON.stringify(faq),
      "FAQPage does not match the FAQ",
    );
    for (const { question, answer } of faq) {
      expect(main.includes(question) && main.includes(answer), `FAQ not visible: ${question}`);
    }
  }
  return problems;
}

/** Checks every page of a finished build. */
export function checkBuild(
  clientDirectory: string,
  siteData: VisaExportResponse,
  siteUrl: string | null,
): { pages: number; problems: string[] } {
  const imageExists = (pathname: string) => existsSync(path.join(clientDirectory, pathname));
  const slugByPath = new Map(
    siteData.countries.map(({ slug }) => [countryPath(DEFAULT_LOCALE, slug), slug]),
  );
  const changesByPath = new Map(
    siteData.changes.map(({ slugFa }) => [changesPath("fa", slugFa), slugFa]),
  );
  let pages = 0;
  const problems: string[] = [];

  for (const page of listPages(siteData)) {
    for (const locale of LOCALES) {
      pages += 1;
      const file = path.join(clientDirectory, page(locale), "index.html");
      if (!existsSync(file)) {
        problems.push(`${page(locale)}: not prerendered`);
        continue;
      }

      const { t } = getI18n(locale);
      const slug = slugByPath.get(page(DEFAULT_LOCALE));
      const country = slug === undefined ? null : getCountryPage(siteData, locale, slug);
      const expected: ExpectedPage = { locale, path: page };
      if (country) {
        expected.text = [
          t("country.title", { name: country.name }),
          t(`status.${country.status}`),
          describeVerification(t, locale, country),
        ];
        expected.faq = getFaq(t, locale, country);
      }
      const period = changesByPath.get(page("fa"));
      const changes = period === undefined ? null : getChangesPage(siteData, locale, period);
      if (changes) {
        expected.text = [
          t("changes.pageTitle", { period: formatPeriod(locale, changes.slug) }),
          ...changes.items.map(({ name }) => name),
          ...(changes.summary ? [changes.summary] : []),
          ...(changes.items.length === 0 ? [t("changes.none")] : []),
        ];
      }
      for (const problem of checkPage(readFileSync(file, "utf8"), expected, siteUrl, imageExists)) {
        problems.push(`${page(locale)}: ${problem}`);
      }
    }
  }
  return { pages, problems };
}
