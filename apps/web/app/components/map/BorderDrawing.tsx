import { geoCentroid, geoDistance } from "d3-geo";
import * as m from "motion/react-m";
import { useEffect, useRef } from "react";

import type { Coordinates, MapShape } from "~/lib/world-map";

const DRAW_MS = 700;
/** Extra delay per radian of distance from the origin. The far side of the Earth is ~3.14 away. */
const DELAY_PER_RADIAN_MS = 450;

interface BorderDrawingProps {
  shapes: readonly MapShape[];
  /** Where drawing starts. */
  origin: Coordinates;
  color: string;
  pathOf: (shape: MapShape) => string;
  onDone: () => void;
}

/** Draws every border once, spreading outward from the origin, on top of the finished map. */
export function BorderDrawing({ shapes, origin, color, pathOf, onDone }: BorderDrawingProps) {
  const groupRef = useRef<SVGGElement>(null);
  // Language and data changes must not start the drawing again, so it uses the first values.
  const startRef = useRef({ shapes, origin, onDone });

  useEffect(() => {
    const start = startRef.current;
    const paths = groupRef.current?.querySelectorAll("path");
    if (!paths) return;
    const delays = start.shapes.map(
      ({ feature }) => geoDistance(geoCentroid(feature), start.origin) * DELAY_PER_RADIAN_MS,
    );
    let cancelled = false;
    let stop = () => {};

    void import("animejs/animation").then(
      ({ animate }) => {
        if (cancelled) return;
        const animation = animate(paths, {
          strokeDashoffset: [1, 0],
          duration: DRAW_MS,
          delay: (_target?: unknown, index = 0) => delays[index] ?? 0,
          ease: "inOutSine",
          onComplete: () => start.onDone(),
        });
        stop = () => animation.cancel();
      },
      () => start.onDone(),
    );
    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  return (
    <m.g
      ref={groupRef}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8 }}
      fill="none"
      stroke={color}
      strokeWidth={1}
      className="pointer-events-none"
    >
      {shapes.map((shape) => (
        // pathLength makes every border 1 unit long, so none has to be measured.
        <path
          key={shape.key}
          d={pathOf(shape)}
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={1}
        />
      ))}
    </m.g>
  );
}
