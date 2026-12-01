import { HOME_COUNTRY_COLOR, HOME_COUNTRY_ISO2 } from "@iran-pass/shared";
import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Globe, { type GlobeMethods } from "react-globe.gl";

import { usePrefersReducedMotion } from "~/lib/device";
import { MAP_COLORS } from "~/lib/category-visuals";
import { createGlobeSurface, GLOBE_MARKER_RADIUS } from "~/lib/globe-surface";
import type { Place } from "~/lib/places";
import { useTheme } from "~/lib/theme";
import { findPlaceAt, locatePlace } from "~/lib/world-map";

import type { MapViewProps } from "./map-view-props";
import { MapControls } from "./MapControls";

const OVERVIEW_ALTITUDE = 1.8;
const FOCUS_ALTITUDE = 1.6;
const MIN_ALTITUDE = 0.3;
const MAX_ALTITUDE = 4;
const MOVE_MS = 1000;
/** Easier to hit than the marker's visible size. */
const MARKER_HIT_RADIUS = GLOBE_MARKER_RADIUS * 1.5;

/** Fades out as the ring grows. */
const ringColor = () => [HOME_COUNTRY_COLOR, `${HOME_COUNTRY_COLOR}00`];

/** Loads three.js, so import it only dynamically, in the browser. */
export default function Globe3D({ layout, filter, selectedId, onSelect, onHover }: MapViewProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeMethods>(undefined);
  /** A place picked on the globe itself is already in view, so the globe does not move. */
  const pickedRef = useRef<string | null>(null);
  const positionedRef = useRef(false);
  const hoverFrameRef = useRef(0);

  const [surface] = useState(createGlobeSurface);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [motionWanted, setMotionWanted] = useState(true);
  /** Rotation and the ring around Iran start and stop together, with one button. */
  const moving = motionWanted && !reducedMotion && selectedId === null;
  const rings = useMemo(() => {
    const home = moving ? locatePlace(layout, HOME_COUNTRY_ISO2) : null;
    return home ? [{ lng: home[0], lat: home[1] }] : [];
  }, [moving, layout]);

  useEffect(
    () => surface.paint({ layout, filter, selectedId, theme }),
    [surface, layout, filter, selectedId, theme],
  );
  useEffect(() => () => surface.dispose(), [surface]);
  useEffect(() => () => cancelAnimationFrame(hoverFrameRef.current), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: container.clientWidth, height: container.clientHeight }),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;
    const controls = globe.controls();
    // Scrolling must still scroll the page, so only touch screens get pinch-to-zoom.
    controls.enableZoom = window.matchMedia("(pointer: coarse)").matches;
    controls.autoRotate = moving;
    controls.autoRotateSpeed = 0.4;
  }, [ready, moving]);

  useEffect(() => {
    const globe = globeRef.current;
    if (!ready || !globe) return;
    const firstTime = !positionedRef.current;
    if (!firstTime && (!selectedId || pickedRef.current === selectedId)) return;
    pickedRef.current = null;
    positionedRef.current = true;

    const coordinates = locatePlace(layout, selectedId ?? HOME_COUNTRY_ISO2);
    if (!coordinates) return;
    const [lng, lat] = coordinates;
    const altitude = selectedId ? FOCUS_ALTITUDE : OVERVIEW_ALTITUDE;
    globe.pointOfView({ lat, lng, altitude }, firstTime || reducedMotion ? 0 : MOVE_MS);
  }, [ready, layout, selectedId, reducedMotion]);

  const placeAt = ({ lat, lng }: { lat: number; lng: number }): Place | null =>
    findPlaceAt(layout, [lng, lat], MARKER_HIT_RADIUS);

  function handlePointerMove({ pointerType, clientX, clientY, buttons }: PointerEvent) {
    // Touch has no hover, and a pressed button means the globe is being dragged.
    if (pointerType === "touch" || buttons) return;
    cancelAnimationFrame(hoverFrameRef.current);
    hoverFrameRef.current = requestAnimationFrame(() => {
      const container = containerRef.current;
      if (!container) return;
      const { left, top } = container.getBoundingClientRect();
      const position = globeRef.current?.toGlobeCoords(clientX - left, clientY - top);
      const place = position ? placeAt(position) : null;
      container.style.cursor = place ? "pointer" : "grab";
      onHover(place && { place });
    });
  }

  function zoomBy(factor: number) {
    const globe = globeRef.current;
    if (!globe) return;
    const altitude = globe.pointOfView().altitude * factor;
    globe.pointOfView(
      { altitude: Math.min(MAX_ALTITUDE, Math.max(MIN_ALTITUDE, altitude)) },
      reducedMotion ? 0 : 300,
    );
  }

  return (
    <div className="relative">
      <div
        ref={containerRef}
        role="img"
        aria-label={t("map.label")}
        // The canvas measures from its left edge in both languages.
        dir="ltr"
        onPointerDown={() => setMotionWanted(false)}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          cancelAnimationFrame(hoverFrameRef.current);
          onHover(null);
        }}
        className="h-[min(100cqw,75dvh,44rem)] w-full overflow-hidden"
      >
        {size.width > 0 && (
          <Globe
            ref={globeRef}
            width={size.width}
            height={size.height}
            backgroundColor="rgba(0,0,0,0)"
            globeMaterial={surface.material}
            atmosphereColor={MAP_COLORS[theme].atmosphere}
            atmosphereAltitude={0.12}
            ringsData={rings}
            ringColor={ringColor}
            ringAltitude={0.004}
            ringMaxRadius={14}
            ringPropagationSpeed={5}
            ringRepeatPeriod={1600}
            animateIn={false}
            showPointerCursor={false}
            onGlobeReady={() => setReady(true)}
            onGlobeClick={(position) => {
              const place = placeAt(position);
              if (!place) return;
              pickedRef.current = place.id;
              onSelect(place.id);
            }}
          />
        )}
      </div>
      <MapControls
        onZoom={(direction) => zoomBy(direction === "in" ? 0.6 : 1 / 0.6)}
        animation={
          reducedMotion || selectedId !== null
            ? undefined
            : { active: moving, onToggle: () => setMotionWanted((wanted) => !wanted) }
        }
      />
    </div>
  );
}
