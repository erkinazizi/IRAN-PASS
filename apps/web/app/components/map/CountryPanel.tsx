import type { VisaCountryResponse } from "@iran-pass/shared";
import { type RefObject, useEffect, useEffectEvent, useId, useRef } from "react";
import { useTranslation } from "react-i18next";

import { formatDate, formatNumber } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { visaCountryUrl } from "~/lib/api";
import type { Place } from "~/lib/places";
import { loadResource, useResource } from "~/lib/resource";

import { PlaceFlag, PlaceStatus } from "./PlaceInfo";

const DETAILS = "mt-4 grid gap-4 text-sm [&_dt]:mb-1 [&_dt]:text-slate-400";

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

  // No dependencies: selecting the place that is already open must also move focus here.
  useEffect(() => {
    if (!focusRequestRef.current) return;
    focusRequestRef.current = false;
    titleRef.current?.focus();
  });

  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    // The search box handles Escape itself while its results are open.
    if (event.key === "Escape" && !event.defaultPrevented) onClose();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => closeOnEscape(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <section
      role="dialog"
      aria-labelledby={titleId}
      className="fixed inset-x-0 bottom-0 z-20 max-h-[60dvh] overflow-y-auto overscroll-contain rounded-t-2xl border border-slate-600 bg-slate-900 p-5 shadow-2xl lg:sticky lg:inset-x-auto lg:top-4 lg:bottom-auto lg:max-h-[calc(100dvh-2rem)] lg:rounded-2xl"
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
          className="-m-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full hover:bg-slate-800"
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
            <dd>
              <PlaceStatus place={place} />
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
    </section>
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
      <p role="status" className="mt-4 text-sm text-slate-400">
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
