import { Component, lazy, type ReactNode, Suspense, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { StatusGroup } from "~/lib/categories";
import type { Place } from "~/lib/places";
import { loadResource, useResource } from "~/lib/resource";
import {
  buildMapLayout,
  reportUnmatchedShapes,
  WORLD_TOPOLOGY_URL,
  type WorldTopology,
} from "~/lib/world-map";

import { LoadError, LoadingMessage } from "./DataMessages";
import { FlatMap } from "./FlatMap";
import type { HoverTarget } from "./map-view-props";
import { PlaceStatus } from "./PlaceInfo";

const Globe3D = lazy(() => import("./Globe3D"));

interface MapStageProps {
  view: "globe" | "map";
  places: readonly Place[];
  filter: StatusGroup | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

/** Loaded on demand: it brings the map geometry code, which the list view does not need. */
export default function MapStage({ view, places, ...viewState }: MapStageProps) {
  const { t } = useTranslation();
  const topology = useResource<WorldTopology>(WORLD_TOPOLOGY_URL);
  const [hovered, setHovered] = useState<HoverTarget | null>(null);

  const layout = useMemo(
    () => (topology.status === "ready" ? buildMapLayout(topology.data, places) : null),
    [topology, places],
  );
  useEffect(() => {
    if (import.meta.env.DEV && layout) reportUnmatchedShapes(layout);
  }, [layout]);

  if (topology.status === "loading") return <LoadingMessage />;
  if (!layout) return <LoadError onRetry={() => void loadResource(WORLD_TOPOLOGY_URL)} />;

  const props = { layout, onHover: setHovered, ...viewState };
  const flatMap = <FlatMap {...props} />;

  return (
    <div>
      {view === "map" ? (
        flatMap
      ) : (
        <GlobeErrorBoundary
          fallback={
            <>
              <p role="status" className="mb-3 text-sm text-slate-300">
                {t("map.globeUnavailable")}
              </p>
              {flatMap}
            </>
          }
        >
          <Suspense fallback={<LoadingMessage />}>
            <Globe3D {...props} />
          </Suspense>
        </GlobeErrorBoundary>
      )}
      {/* Pointer only: the list view is the equivalent for keyboards and screen readers. */}
      <div
        aria-hidden
        className="flex min-h-10 flex-wrap items-center justify-center gap-x-3 text-sm"
      >
        {hovered ? (
          <>
            {hovered.place && <strong>{hovered.place.name}</strong>}
            <PlaceStatus place={hovered.place} />
          </>
        ) : (
          <span className="text-slate-400">{t("map.hint")}</span>
        )}
      </div>
    </div>
  );
}

interface GlobeErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

/** Covers browsers without WebGL and a globe chunk that fails to download. */
class GlobeErrorBoundary extends Component<GlobeErrorBoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
