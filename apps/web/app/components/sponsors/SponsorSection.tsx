import type { Sponsor, VisaCountryResponse } from "@iran-pass/shared";
import { useId, useRef, useState } from "react";

import { useLocale } from "~/i18n/use-locale";
import { useSponsorsText } from "~/i18n/sponsors-text";
import { API_URL, sponsorLinkUrl, visaCountryUrl } from "~/lib/api";
import { useImpression } from "~/lib/impressions";
import { useResource } from "~/lib/resource";

import { ReportForm } from "./ReportForm";

interface SponsorSectionProps {
  iso2: string;
  name: string;
  /** It has to fit the headings around it. */
  heading: "h2" | "h3";
  className?: string;
}

/**
 * The country's sponsors, or nothing. They are never part of the prerendered pages: a suspended
 * agency has to disappear at once, and not at the next build.
 */
export default function SponsorSection({
  iso2,
  name,
  heading: Heading,
  className,
}: SponsorSectionProps) {
  const { t } = useSponsorsText();
  const locale = useLocale();
  const titleId = useId();
  const country = useResource<VisaCountryResponse>(visaCountryUrl(iso2, locale));
  const sponsors = country.status === "ready" ? country.data.country.sponsors : [];
  if (sponsors.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className={className}>
      <Heading id={titleId} className="text-lg font-bold">
        {t("title", { name })}
      </Heading>
      <p className="mt-1 mb-3 text-sm text-muted">{t("note")}</p>
      <ul className="space-y-3">
        {sponsors.map((sponsor) => (
          <SponsorCard key={sponsor.id} sponsor={sponsor} />
        ))}
      </ul>
    </section>
  );
}

function SponsorCard({ sponsor }: { sponsor: Sponsor }) {
  const { t } = useSponsorsText();
  const locale = useLocale();
  const ref = useRef<HTMLLIElement>(null);
  useImpression(ref, sponsor.id);
  const { id, name, logoUrl, description, languages, isFeatured } = sponsor;
  const languageNames = new Intl.ListFormat(locale).format(
    languages.map((language) => t(`language.${language}`)),
  );

  return (
    <li
      ref={ref}
      className={`rounded-xl border bg-raised/40 p-4 ${isFeatured ? "border-accent" : "border-line/60"}`}
    >
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        <span className="rounded-full bg-accent px-2 py-0.5 font-bold text-canvas">
          {t("label")}
        </span>
        {isFeatured && (
          <span className="rounded-full border border-accent px-2 py-0.5 text-accent">
            {t("featured")}
          </span>
        )}
      </div>
      <a
        href={sponsorLinkUrl(id)}
        target="_blank"
        rel="sponsored noopener"
        className="group flex min-h-11 items-center gap-3 font-bold"
      >
        {logoUrl && <Logo url={logoUrl} isLarge={isFeatured} />}
        <span className="min-w-0 break-words underline underline-offset-4">{name}</span>
        <span className="sr-only"> {t("newTab")}</span>
      </a>
      {description && <p className="mt-2 text-sm break-words">{description}</p>}
      {languages.length > 0 && (
        <p className="mt-2 text-xs text-muted">{t("languages", { languages: languageNames })}</p>
      )}
      <ReportForm sponsorshipId={id} name={name} />
    </li>
  );
}

/** Logos can have any background, so they always get a white one. */
function Logo({ url, isLarge }: { url: string; isLarge: boolean }) {
  const [isBroken, setIsBroken] = useState(false);
  if (isBroken) return null;
  const size = isLarge ? 64 : 40;
  return (
    <img
      src={API_URL + url}
      // The name is right next to it.
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setIsBroken(true)}
      className={`shrink-0 rounded-lg bg-white object-contain p-1 ${isLarge ? "size-16" : "size-10"}`}
    />
  );
}
