import { HOME_COUNTRY_COLOR, VISA_COLORS } from "@iran-pass/shared";

import type { Category } from "./categories";
import type { Theme } from "./theme";

/** Width and height of a pattern tile. */
export const PATTERN_SIZE = 8;

interface CategoryVisual {
  color: string;
  /** SVG path inside one repeating pattern tile. Null is a plain fill. */
  pattern: string | null;
  /** Color of the pattern and of icons drawn on top of `color`. */
  ink: "dark" | "light";
  /** SVG path in a 16x16 box, drawn with a stroke. */
  icon: string;
}

/** Each category has its own color, pattern and icon, so color is never the only cue. */
export const CATEGORY_VISUALS: Record<Category, CategoryVisual> = {
  "visa-free": {
    color: VISA_COLORS.VISA_FREE,
    pattern: null,
    ink: "dark",
    icon: "M3 8.5l3.5 3.5L13 4.5",
  },
  "on-arrival": {
    color: VISA_COLORS.VISA_ON_ARRIVAL,
    pattern: "M-2 2L2 -2M0 8L8 0M6 10L10 6",
    ink: "dark",
    icon: "M8 2v8M4.5 7L8 10.5 11.5 7M3 13.5h10",
  },
  online: {
    color: VISA_COLORS.E_VISA,
    pattern: "M1.5 2h1M5.5 6h1",
    ink: "dark",
    icon: "M2 3h12v8H2zM6 14h4M8 11v3",
  },
  required: {
    color: VISA_COLORS.VISA_REQUIRED,
    pattern: "M0 4h8",
    ink: "dark",
    icon: "M4 2h8v12H4zM6 5h4M6 8h4M6 11h2",
  },
  "no-admission": {
    color: VISA_COLORS.NO_ADMISSION,
    pattern: "M0 0L8 8M8 0L0 8",
    ink: "light",
    icon: "M4 4l8 8M12 4l-8 8",
  },
  unknown: {
    color: VISA_COLORS.UNKNOWN,
    pattern: "M4 1v3",
    ink: "dark",
    icon: "M5.5 6a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .7-1 1.7M8 12.5v.5",
  },
  home: {
    color: HOME_COUNTRY_COLOR,
    pattern: "M4 2v4M2 4h4",
    ink: "dark",
    icon: "M2 8l6-5.5L14 8M4 7v6.5h8V7",
  },
};

/** Semi-transparent, so the status color still dominates. */
export const PATTERN_INK = {
  dark: "rgb(2 6 23 / 0.35)",
  light: "rgb(248 250 252 / 0.45)",
};

interface MapColors {
  ocean: string;
  border: string;
  markerBorder: string;
  selection: string;
  /** Glow around the globe. */
  atmosphere: string;
}

/** Everything on the map that is not a status. These match the themes in styles/app.css. */
export const MAP_COLORS: Record<Theme, MapColors> = {
  dark: {
    ocean: "#182260",
    border: "#0b1238",
    markerBorder: "#f1f4ff",
    selection: "#ffffff",
    atmosphere: "#8ea2ff",
  },
  light: {
    ocean: "#bfd3f5",
    border: "#101a45",
    markerBorder: "#101a45",
    selection: "#101a45",
    atmosphere: "#5f86d9",
  },
};

/** Opacity of places that the active filter excludes. */
export const DIMMED_OPACITY = 0.15;
