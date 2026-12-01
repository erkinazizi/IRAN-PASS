import { geoNaturalEarth1, geoPath } from "d3-geo";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { memo, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";

import { type Category, categoryOf, matchesFilter, STATUS_GROUPS } from "~/lib/categories";
import { DIMMED_OPACITY, MAP_COLORS } from "~/lib/category-visuals";
import { type CountryFeature, locatePlace } from "~/lib/world-map";

import { CategoryPattern } from "./CategorySymbol";
import type { MapViewProps } from "./map-view-props";
import { MapControls } from "./MapControls";

const WIDTH = 960;
const HEIGHT = 500;
const MAX_ZOOM = 16;
const FOCUS_ZOOM = 4;
const MARKER_RADIUS = 3;
const CATEGORIES: readonly Category[] = [...STATUS_GROUPS, "home"];

const projection = geoNaturalEarth1().fitExtent(
  [
    [4, 4],
    [WIDTH - 4, HEIGHT - 4],
  ],
  { type: "Sphere" },
);
const toPath = geoPath(projection).digits(2);
const spherePath = toPath({ type: "Sphere" }) ?? undefined;

// Drawing a country's outline is the slow part, and it never changes.
const pathCache = new WeakMap<CountryFeature, string>();

function countryPath(feature: CountryFeature): string {
  let path = pathCache.get(feature);
  if (path === undefined) {
    path = toPath(feature) ?? "";
    pathCache.set(feature, path);
  }
  return path;
}

export const FlatMap = memo(function FlatMap({
  layout,
  filter,
  selectedId,
  onSelect,
  onHover,
}: MapViewProps) {
  const { t } = useTranslation();
  const patternPrefix = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const contentRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown>>(null);
  /** A place picked on the map itself is already in view, so the map does not move. */
  const pickedRef = useRef<string | null>(null);

  const fill = (category: Category) => `url(#${patternPrefix}-${category})`;
  const pick = (id: string) => {
    pickedRef.current = id;
    onSelect(id);
  };

  // d3-zoom moves the map without rendering it again, which keeps panning smooth on phones.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    let scale = 1;
    const behavior = zoom<SVGSVGElement, unknown>()
      .extent([
        [0, 0],
        [WIDTH, HEIGHT],
      ])
      .translateExtent([
        [0, 0],
        [WIDTH, HEIGHT],
      ])
      .scaleExtent([1, MAX_ZOOM])
      // Scrolling must still scroll the page: zooming takes Ctrl/Cmd + wheel or two fingers, and
      // one finger pans only once zoomed in.
      .filter((event: MouseEvent | TouchEvent | WheelEvent) => {
        if (event.type === "wheel") return event.ctrlKey || event.metaKey;
        if ("touches" in event) return event.touches.length > 1 || scale > 1;
        return !event.ctrlKey && !event.button;
      })
      .on("zoom", ({ transform }) => {
        scale = transform.k;
        svg.style.touchAction = scale > 1 ? "none" : "pan-y";
        contentRef.current?.setAttribute("transform", transform.toString());
      });
    const selection = select(svg);
    selection.call(behavior).on("dblclick.zoom", null);
    svg.style.touchAction = "pan-y";
    zoomRef.current = behavior;
    return () => {
      selection.on(".zoom", null);
    };
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !selectedId || pickedRef.current === selectedId) return;
    pickedRef.current = null;
    const coordinates = locatePlace(layout, selectedId);
    const point = coordinates && projection(coordinates);
    if (!point) return;
    zoomRef.current?.transform(
      select(svg),
      zoomIdentity
        .translate(WIDTH / 2, HEIGHT / 2)
        .scale(FOCUS_ZOOM)
        .translate(-point[0], -point[1]),
    );
  }, [layout, selectedId]);

  function zoomBy(factor: number) {
    if (svgRef.current) zoomRef.current?.scaleBy(select(svgRef.current), factor);
  }

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        role="img"
        aria-label={t("map.label")}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full cursor-grab"
        onPointerLeave={() => onHover(null)}
      >
        <defs>
          {CATEGORIES.map((category) => (
            <CategoryPattern
              key={category}
              id={`${patternPrefix}-${category}`}
              category={category}
            />
          ))}
        </defs>
        <g ref={contentRef}>
          <path d={spherePath} fill={MAP_COLORS.ocean} onPointerEnter={() => onHover(null)} />
          {layout.shapes.map(({ key, feature, place }) => (
            <path
              key={key}
              data-shape={key}
              data-category={categoryOf(place)}
              d={countryPath(feature)}
              fill={fill(categoryOf(place))}
              opacity={matchesFilter(place, filter) ? 1 : DIMMED_OPACITY}
              stroke={MAP_COLORS.border}
              strokeWidth={0.5}
              vectorEffect="non-scaling-stroke"
              className={place ? "cursor-pointer hover:brightness-125" : undefined}
              onClick={place ? () => pick(place.id) : undefined}
              onPointerEnter={() => onHover({ place })}
            />
          ))}
          {layout.shapes
            .filter(({ place }) => place && place.id === selectedId)
            .map(({ key, feature }) => (
              <path
                key={key}
                d={countryPath(feature)}
                fill="none"
                stroke={MAP_COLORS.selection}
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
                className="pointer-events-none"
              />
            ))}
          {layout.markers.map(({ place, coordinates }) => {
            const [x, y] = projection(coordinates) ?? [0, 0];
            const selected = place.id === selectedId;
            return (
              <circle
                key={place.id}
                data-marker={place.id}
                data-category={categoryOf(place)}
                cx={x}
                cy={y}
                r={MARKER_RADIUS}
                fill={fill(categoryOf(place))}
                opacity={matchesFilter(place, filter) ? 1 : DIMMED_OPACITY}
                stroke={selected ? MAP_COLORS.selection : MAP_COLORS.markerBorder}
                strokeWidth={selected ? 3 : 0.75}
                vectorEffect="non-scaling-stroke"
                className="cursor-pointer hover:brightness-125"
                onClick={() => pick(place.id)}
                onPointerEnter={() => onHover({ place })}
              />
            );
          })}
        </g>
      </svg>
      <MapControls onZoom={(direction) => zoomBy(direction === "in" ? 2 : 0.5)} />
    </div>
  );
});
