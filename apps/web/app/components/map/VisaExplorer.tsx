import { type Locale, LOCALES, type VisaCurrentResponse } from "@iran-pass/shared";
import { lazy, Suspense, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

import { formatDate } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { currentVisasUrl } from "~/lib/api";
import { countByGroup, isStatusGroup, type StatusGroup } from "~/lib/categories";
import { isLowEndDevice, usePrefersReducedMotion } from "~/lib/device";
import { buildPlaces } from "~/lib/places";
import { loadResource, useResource } from "~/lib/resource";
import { useHydrated } from "~/lib/use-hydrated";

import { CountryList } from "./CountryList";
import { CountryPanel } from "./CountryPanel";
import { CountrySearch } from "./CountrySearch";
import { LoadError, LoadingMessage } from "./DataMessages";
import { Legend } from "./Legend";
import { StatusFilter } from "./StatusFilter";
import { isView, type View, ViewSwitch } from "./ViewSwitch";

const MapStage = lazy(() => import("./MapStage"));

const OTHER_LOCALE = Object.fromEntries(
  LOCALES.map((locale) => [locale, LOCALES.find((other) => other !== locale) ?? locale]),
) as Record<Locale, Locale>;

type ExplorerParam = "country" | "view" | "status";

/**
 * View, filter and selected place. They live in the URL, so they survive a language switch and can
 * be shared. Prerendered HTML does not know the query string, so it applies after hydration.
 */
function useExplorerState() {
  const hydrated = useHydrated();
  const reducedMotion = usePrefersReducedMotion();
  const [params, setParams] = useSearchParams();

  const viewParam = params.get("view");
  const defaultView = () => (reducedMotion || isLowEndDevice() ? "map" : "globe");
  const view: View | null = !hydrated ? null : isView(viewParam) ? viewParam : defaultView();

  const statusParam = hydrated ? params.get("status") : null;
  const filter = isStatusGroup(statusParam) ? statusParam : null;
  const selectedId = hydrated ? params.get("country") : null;

  const setParam = useCallback(
    (name: ExplorerParam, value: string | null) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value === null) next.delete(name);
          else next.set(name, value);
          return next;
        },
        // Only opening a place adds a history entry, so Back closes the panel.
        { replace: name !== "country" || value === null, preventScrollReset: true },
      );
    },
    [setParams],
  );

  return { view, filter, selectedId, setParam };
}

export function VisaExplorer() {
  const { t } = useTranslation();
  const locale = useLocale();
  const { view, filter, selectedId, setParam } = useExplorerState();

  const url = currentVisasUrl(locale);
  const current = useResource<VisaCurrentResponse>(url);
  // For its country names, so search works in both languages. Everything else works without it.
  const other = useResource<VisaCurrentResponse>(currentVisasUrl(OTHER_LOCALE[locale]));
  const countries = current.status === "ready" ? current.data.countries : null;
  const otherCountries = other.status === "ready" ? other.data.countries : undefined;
  const places = useMemo(
    () => (countries ? buildPlaces(locale, countries, otherCountries) : null),
    [locale, countries, otherCountries],
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const panelFocusRef = useRef(false);
  const returnFocusRef = useRef<Element | null>(null);

  const select = useCallback(
    (id: string) => {
      returnFocusRef.current = document.activeElement;
      panelFocusRef.current = true;
      setParam("country", id);
    },
    [setParam],
  );

  function closePanel() {
    setParam("country", null);
    const opener = returnFocusRef.current;
    // The opener may be gone (e.g. filtered out), or the panel may have been open from the start.
    const target =
      opener instanceof HTMLElement && opener !== document.body && opener.isConnected
        ? opener
        : containerRef.current;
    target?.focus({ preventScroll: true });
    returnFocusRef.current = null;
  }

  if (current.status === "loading") return <LoadingMessage />;
  if (current.status === "error") return <LoadError onRetry={() => void loadResource(url)} />;
  if (current.status === "empty" || !places) {
    return <p className="py-24 text-center text-slate-300">{t("data.empty")}</p>;
  }

  const selected = places.find(({ id }) => id === selectedId);
  const viewProps = { places, filter, selectedId: selected?.id ?? null, onSelect: select };

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      className={`outline-none ${selected ? "max-lg:pb-[60dvh]" : ""}`}
    >
      <p className="text-sm text-slate-300">
        {t("data.lastUpdated", {
          date: formatDate(locale, new Date(current.data.snapshot.publishedAt)),
        })}
      </p>
      <div className="my-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <CountrySearch places={places} onSelect={select} />
        <ViewSwitch value={view} onChange={(value) => setParam("view", value)} />
      </div>
      <StatusFilter
        counts={countByGroup(places)}
        value={filter}
        onChange={(value: StatusGroup | null) => setParam("status", value)}
      />
      <div
        className={`mt-6 ${selected ? "lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6" : ""}`}
      >
        <div>
          {view === "list" ? (
            <CountryList {...viewProps} />
          ) : (
            <div className="@container relative">
              <Suspense fallback={<LoadingMessage />}>
                {view && <MapStage view={view} {...viewProps} />}
              </Suspense>
              <Legend floating={view === "globe"} />
            </div>
          )}
        </div>
        {selected && (
          <CountryPanel place={selected} focusRequestRef={panelFocusRef} onClose={closePanel} />
        )}
      </div>
    </div>
  );
}
