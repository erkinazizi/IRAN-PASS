import { DEFAULT_LOCALE, type Locale, LOCALES } from "@iran-pass/shared";
import type { MetaDescriptor } from "react-router";

import type { FaqItem } from "./country-content";
import { absoluteUrl, parseSiteUrl, SHARE_IMAGE_SIZE } from "./site-paths";

const SITE_URL = parseSiteUrl(import.meta.env.VITE_SITE_URL);
const OPEN_GRAPH_LOCALE: Record<Locale, string> = { fa: "fa_IR", en: "en_US" };

interface PageMeta {
  locale: Locale;
  title: string;
  description: string;
  /** The page's path in each language. */
  path: (locale: Locale) => string;
  image: { path: string; alt: string };
}

/** Title, description, canonical URL, language alternates and share preview. */
export function pageMeta({ locale, title, description, path, image }: PageMeta): MetaDescriptor[] {
  const url = (target: Locale) => absoluteUrl(path(target), SITE_URL);
  const alternate = (hrefLang: string, target: Locale): MetaDescriptor => ({
    tagName: "link",
    rel: "alternate",
    hrefLang,
    href: url(target),
  });
  const imageUrl = absoluteUrl(image.path, SITE_URL);

  return [
    { title },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url(locale) },
    ...LOCALES.map((target) => alternate(target, target)),
    alternate("x-default", DEFAULT_LOCALE),
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: "IRAN-PASS" },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:url", content: url(locale) },
    { property: "og:locale", content: OPEN_GRAPH_LOCALE[locale] },
    ...LOCALES.filter((other) => other !== locale).map((other) => ({
      property: "og:locale:alternate",
      content: OPEN_GRAPH_LOCALE[other],
    })),
    { property: "og:image", content: imageUrl },
    { property: "og:image:width", content: String(SHARE_IMAGE_SIZE.width) },
    { property: "og:image:height", content: String(SHARE_IMAGE_SIZE.height) },
    { property: "og:image:alt", content: image.alt },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}

export interface Breadcrumb {
  name: string;
  path: string;
}

export function breadcrumbJsonLd(locale: Locale, items: readonly Breadcrumb[]): MetaDescriptor {
  return {
    "script:ld+json": {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      inLanguage: locale,
      itemListElement: items.map(({ name, path }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name,
        item: absoluteUrl(path, SITE_URL),
      })),
    },
  };
}

export function faqJsonLd(locale: Locale, items: readonly FaqItem[]): MetaDescriptor {
  return {
    "script:ld+json": {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: locale,
      mainEntity: items.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
  };
}
