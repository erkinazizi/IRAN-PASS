import { geoEquirectangular, geoPath } from "d3-geo";
import { CanvasTexture, MeshBasicMaterial, SRGBColorSpace } from "three";

import { categoryOf, matchesFilter, type StatusGroup } from "./categories";
import {
  CATEGORY_VISUALS,
  DIMMED_OPACITY,
  MAP_COLORS,
  PATTERN_INK,
  PATTERN_SIZE,
} from "./category-visuals";
import type { Category } from "./categories";
import type { Theme } from "./theme";
import type { MapLayout } from "./world-map";

const WIDTH = 4096;
const HEIGHT = WIDTH / 2;
const PIXELS_PER_DEGREE = WIDTH / 360;
/** Pattern tiles and lines are drawn larger than on the flat map, to suit the texture's size. */
const SCALE = 3;

/** Radius of a small country's marker, in degrees. */
export const GLOBE_MARKER_RADIUS = 0.8;

interface GlobeSurfaceState {
  layout: MapLayout;
  filter: StatusGroup | null;
  selectedId: string | null;
  theme: Theme;
}

function createPatternTile(category: Category): HTMLCanvasElement {
  const { color, pattern, ink } = CATEGORY_VISUALS[category];
  const tile = document.createElement("canvas");
  tile.width = tile.height = PATTERN_SIZE * SCALE;
  const context = tile.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.fillStyle = color;
  context.fillRect(0, 0, tile.width, tile.height);
  if (pattern) {
    context.scale(SCALE, SCALE);
    context.strokeStyle = PATTERN_INK[ink];
    context.lineWidth = 1.5;
    context.stroke(new Path2D(pattern));
  }
  return tile;
}

/**
 * Paints the whole map onto one texture for the globe. Compared with one 3D mesh per country this
 * renders faster, and shows the same patterns as the flat map (per-country meshes would stretch
 * them). The texture is drawn here, so no image is downloaded.
 */
export function createGlobeSurface() {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  const ctx = context;

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  // Unlit, so colors match the legend exactly.
  const material = new MeshBasicMaterial({ map: texture });

  const projection = geoEquirectangular()
    .translate([WIDTH / 2, HEIGHT / 2])
    .scale(WIDTH / (2 * Math.PI))
    .precision(0.1);
  const draw = geoPath(projection, ctx);

  const fills = new Map<Category, CanvasPattern>();
  function fillFor(category: Category): CanvasPattern {
    const existing = fills.get(category);
    if (existing) return existing;
    const created = ctx.createPattern(createPatternTile(category), "repeat");
    if (!created) throw new Error("Canvas patterns are not available");
    fills.set(category, created);
    return created;
  }

  return {
    material,

    paint({ layout, filter, selectedId, theme }: GlobeSurfaceState) {
      const colors = MAP_COLORS[theme];
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.ocean;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.lineJoin = "round";

      for (const { feature, place } of layout.shapes) {
        ctx.globalAlpha = matchesFilter(place, filter) ? 1 : DIMMED_OPACITY;
        ctx.beginPath();
        draw(feature);
        ctx.fillStyle = fillFor(categoryOf(place));
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = colors.border;
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
      for (const { feature, place } of layout.shapes) {
        if (!place || place.id !== selectedId) continue;
        ctx.beginPath();
        draw(feature);
        ctx.lineWidth = 8;
        ctx.strokeStyle = colors.selection;
        ctx.stroke();
      }

      for (const { place, coordinates } of layout.markers) {
        const [x, y] = projection(coordinates) ?? [0, 0];
        const radius = GLOBE_MARKER_RADIUS * PIXELS_PER_DEGREE;
        const selected = place.id === selectedId;
        ctx.globalAlpha = matchesFilter(place, filter) ? 1 : DIMMED_OPACITY;
        ctx.beginPath();
        // The texture stretches sideways toward the poles. Widening the dot cancels that out.
        ctx.ellipse(
          x,
          y,
          radius / Math.cos((coordinates[1] * Math.PI) / 180),
          radius,
          0,
          0,
          2 * Math.PI,
        );
        ctx.fillStyle = fillFor(categoryOf(place));
        ctx.fill();
        ctx.lineWidth = selected ? 8 : 2;
        ctx.strokeStyle = selected ? colors.selection : colors.markerBorder;
        ctx.stroke();
      }

      texture.needsUpdate = true;
    },

    dispose() {
      texture.dispose();
      material.dispose();
    },
  };
}
