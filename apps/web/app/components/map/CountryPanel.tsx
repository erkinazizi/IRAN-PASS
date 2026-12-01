import type { VisaCountryResponse } from "@iran-pass/shared";
import { useIsPresent } from "motion/react";
import * as m from "motion/react-m";
import { type RefObject, useEffect, useEffectEvent, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { inlineEndOffset } from "~/components/motion/direction";
import { LottieIcon, type LottieIconName } from "~/components/motion/LottieIcon";
import { LazySponsors } from "~/components/sponsors/LazySponsors";
import { formatDate, formatNumber } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { visaCountryUrl } from "~/lib/api";
import { type Category, categoryOf } from "~/lib/categories";
import { useMediaQuery } from "~/lib/device";
import type { Place } from "~/lib/places";
import { countryPath } from "~/lib/site-paths";
import { loadResource, useResource } from "~/lib/resource";

import { PlaceFlag, PlaceStatus } from "./PlaceInfo";

const DETAILS = "mt-4 grid gap-4 text-sm [&_dt]:mb-1 [&_dt]:text-muted";

/** An icon for what comes next: go, land, or get your passport ready. */
const ICONS: Partial<Record<Category, LottieIconName>> = {
  "visa-free": "check",
  "on-arrival": "plane",
  online: "passport",
  required: "passport",
};

interface CountryPanelProps {
  place: Place;
  /**
   * Set by whoever selects a place. The panel takes focus and resets it, so opening a shared link
   * or switching language with a place selected does not move focus.
   */
  focusRequestRef: RefObject<boolean>;
  onClose: () => void;
}

/** A bottom sheet on small screens, a side panel on large ones. The page behind stays usable. */
export function CountryPanel({ place, focusRequestRef, onClose }: CountryPanelProps) {
  const { t } = useTranslation();
  const locale = useLocale();
  const titleId = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Stays in the page while it animates out, but must no longer react to anything.
  const isPresent = useIsPresent();
  const isSidePanel = useMediaQuery("(min-width: 64rem)");
  const hidden = isSidePanel
    ? { opacity: 0, x: inlineEndOffset(locale, 48), y: 0 }
    : { opacity: 1, x: 0, y: "100%" };
  const icon = ICONS[categoryOf(place)];

  // No dependencies: selecting the place that is already open must also move focus here.
  useEffect(() => {
    if (!focusRequestRef.current) return;
    focusRequestRef.current = false;
    titleRef.current?.focus();
  });

  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    // The search box handles Escape itself while its results are open.
    if (isPresent && event.key === "Escape" && !event.defaultPrevented) onClose();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => closeOnEscape(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <m.section
      role="dialog"
      aria-labelledby={titleId}
      inert={!isPresent}
      initial={hidden}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={hidden}
      className="fixed inset-x-0 bottom-0 z-20 max-h-[60dvh] overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-surface p-5 shadow-2xl lg:sticky lg:inset-x-auto lg:self-start lg:top-4 lg:col-start-2 lg:row-start-2 xl:col-start-3 xl:row-span-2 xl:row-start-1 lg:bottom-auto lg:max-h-[calc(100dvh-2rem)] lg:rounded-2xl"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-7 items-center">
          <PlaceFlag place={place} />
        </span>
        <h2 ref={titleRef} id={titleId} tabIndex={-1} className="grow text-xl font-bold">
          {place.name}
        </h2>
        <button
          type="button"
          aria-label={t("panel.close")}
          onClick={onClose}
          className="-m-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-raised"
        >
          <svg aria-hidden viewBox="0 0 16 16" width={16} height={16}>
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth={2} />
          </svg>
        </button>
      </div>

      {place.status === null ? (
        <div className="mt-4 text-sm">
          <PlaceStatus place={place} />
        </div>
      ) : (
        <dl className={DETAILS}>
          <div>
            <dt>{t("list.status")}</dt>
            <dd className="flex min-h-12 items-center justify-between gap-3">
              <PlaceStatus place={place} />
              {/* The key replays the icon for each country. */}
              {icon && <LottieIcon key={place.id} name={icon} />}
            </dd>
          </div>
          {place.maxStayDays !== null && (
            <div>
              <dt>{t("panel.maxStay")}</dt>
              <dd>
                {t("panel.days", {
                  count: place.maxStayDays,
                  formatted: formatNumber(locale, place.maxStayDays),
                })}
              </dd>
            </div>
          )}
          {place.notes && (
            <div>
              <dt>{t("panel.notes")}</dt>
              <dd className="whitespace-pre-line">{place.notes}</dd>
            </div>
          )}
        </dl>
      )}
      {place.iso2 && <SourceDetails iso2={place.iso2} />}
      {place.iso2 && place.status && (
        <LazySponsors
          // Otherwise, a half-written report could move to the next country's sponsor.
          key={place.iso2}
          iso2={place.iso2}
          name={place.name}
          status={place.status}
          heading="h3"
          className="mt-6 border-t border-line/40 pt-4"
        />
      )}
      {place.slug && (
        <p className="mt-4 text-sm">
          <Link
            to={countryPath(locale, place.slug)}
            // Crawlers find these pages elsewhere, and most visitors only look at the panel.
            prefetch="intent"
            className="underline underline-offset-4"
          >
            {t("panel.fullDetails")}
          </Link>
        </p>
      )}
    </m.section>
  );
}

/** The official source and verification date, which only the per-country endpoint returns. */
function SourceDetails({ iso2 }: { iso2: string }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const url = visaCountryUrl(iso2, locale);
  const details = useResource<VisaCountryResponse>(url);

  if (details.status === "loading") {
    return (
      <p role="status" className="mt-4 text-sm text-muted">
        {t("panel.loadingSource")}
      </p>
    );
  }
  if (details.status === "error") {
    return (
      <p role="alert" className="mt-4 text-sm">
        {t("panel.sourceError")}{" "}
        <button
          type="button"
          onClick={() => void loadResource(url)}
          className="cursor-pointer underline"
        >
          {t("data.retry")}
        </button>
      </p>
    );
  }
  if (details.status === "empty") return null;

  const { sourceUrl, verifiedAt } = details.data.country;
  if (!sourceUrl && !verifiedAt) return null;
  return (
    <dl className={DETAILS}>
      {sourceUrl && /^https?:\/\//i.test(sourceUrl) && (
        <div>
          <dt>{t("panel.source")}</dt>
          <dd>
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="break-words underline underline-offset-4"
            >
              {t("panel.sourceLink")}
            </a>
          </dd>
        </div>
      )}
      {verifiedAt && (
        <div>
          <dt>{t("panel.verifiedAt")}</dt>
          <dd>{formatDate(locale, new Date(verifiedAt))}</dd>
        </div>
      )}
    </dl>
  );
}
