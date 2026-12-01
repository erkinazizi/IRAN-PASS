import type { VisaStatus } from "./visa-status";

/**
 * The only place visa status colors are defined. Never rely on color alone in the UI:
 * pair it with an icon or pattern.
 */
export const VISA_COLORS: Record<VisaStatus, string> = {
  VISA_FREE: "#22C55E",
  VISA_ON_ARRIVAL: "#86EFAC",
  E_VISA: "#3B82F6",
  ETA: "#3B82F6",
  VISA_REQUIRED: "#EF4444",
  NO_ADMISSION: "#374151",
  UNKNOWN: "#9CA3AF",
};

/** Marks the passport's own country on the map. It is not a visa status. */
export const HOME_COUNTRY_COLOR = "#FACC15";
