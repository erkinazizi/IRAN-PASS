import { type Locale, LOCALES, type VisaCurrentResponse } from "@iran-pass/shared";
import { AnimatePresence } from "motion/react";
import { lazy, type ReactNode, Suspense, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

import { PAGE_SLIDE } from "~/components/motion/PageTransition";
import { formatDate } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { currentVisasUrl } from "~/lib/api";
import { countByGroup, isStatusGroup } from "~/lib/categories";
import { isLowEndDevice, usePrefersReducedMotion } from "~/lib/device";
import { buildPlaces } from "~/lib/places";
import { loadResource, useResource } from "~/lib/resource";
import { useHydrated } from "~/lib/use-hydrated";

import { CountryList } from "./CountryList";
import { CountryPanel } from "./CountryPanel";
import { CountrySearch } from "./CountrySearch";
import { LoadError, LoadingMessage } from "./DataMessages";
import { Legend } from "./Legend";
import { StatsSummary } from "./StatsSummary";
import { StatusFilter } from "./StatusFilter";
import { isView, type View, ViewSwitch } from "./ViewSwitch";

const LatestChanges = lazy(() => import("./LatestChanges"));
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

/** The whole home page. The introduction sits above the controls, beside the map if it fits. */
export function VisaExplorer({ children }: { children?: ReactNode }) {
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

  const selected = places?.find(({ id }) => id === selectedId);
  const unavailable = current.status === "error" || current.status === "empty";

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      // With the panel open (even while it animates out), the grid has a column for it. Small
      // screens show it as a sheet over the page instead, so they need space to scroll past it.
      // Columns must never grow to fit their content: the globe's canvas is as wide as its column,
      // so the two would keep making each other wider.
      className="grid grid-cols-1 gap-x-8 gap-y-6 outline-none max-lg:has-[[role=dialog]]:pb-[60dvh] lg:has-[[role=dialog]]:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[24rem_minmax(0,1fr)] xl:grid-rows-[auto_1fr] xl:has-[[role=dialog]]:grid-cols-[24rem_minmax(0,1fr)_18rem]"
    >
      <div {...PAGE_SLIDE} className="min-w-0 lg:col-span-full xl:col-span-1">
        {children}
        {/* Rendered before the data arrives, so nothing below jumps when it does. */}
        <p className="mt-4 min-h-5 text-sm text-muted">
          {current.status === "ready" &&
            t("data.lastUpdated", {
              date: formatDate(locale, new Date(current.data.snapshot.publishedAt)),
            })}
        </p>
        {!unavailable && (
          <>
            <div className="my-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between xl:flex-col">
              <CountrySearch places={places ?? []} onSelect={select} />
              <ViewSwitch value={view} onChange={(value) => setParam("view", value)} />
            </div>
            <StatusFilter value={filter} onChange={(value) => setParam("status", value)} />
          </>
        )}
      </div>

      <div
        {...PAGE_SLIDE}
        className="min-h-[min(100vw,75dvh,44rem)] min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1"
      >
        {current.status === "error" ? (
          <LoadError onRetry={() => void loadResource(url)} />
        ) : current.status === "empty" ? (
          <p className="py-24 text-center text-muted">{t("data.empty")}</p>
        ) : !places || !view ? (
          <LoadingMessage />
        ) : view === "list" ? (
          <CountryList
            places={places}
            filter={filter}
            selectedId={selected?.id ?? null}
            onSelect={select}
          />
        ) : (
          <div className="@container relative">
            <Suspense fallback={<LoadingMessage />}>
              <MapStage
                view={view}
                places={places}
                filter={filter}
                selectedId={selected?.id ?? null}
                onSelect={select}
              />
            </Suspense>
            <Legend floating={view === "globe"} />
          </div>
        )}
      </div>

      {places && (
        <div className="lg:col-span-full xl:col-span-1 xl:col-start-1 xl:row-start-2">
          <StatsSummary counts={countByGroup(places)} />
        </div>
      )}

      {places && (
        <div className="col-span-full empty:hidden">
          <Suspense>
            <LatestChanges />
          </Suspense>
        </div>
      )}

      <AnimatePresence>
        {selected && (
          <CountryPanel
            key="panel"
            place={selected}
            focusRequestRef={panelFocusRef}
            onClose={closePanel}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
