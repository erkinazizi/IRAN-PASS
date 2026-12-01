import type { StatusGroup } from "~/lib/categories";
import type { Place } from "~/lib/places";
import type { MapLayout } from "~/lib/world-map";

/** The flat map and the globe are interchangeable. */
export interface MapViewProps {
  layout: MapLayout;
  filter: StatusGroup | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Null when the pointer is not over a country. */
  onHover: (target: HoverTarget | null) => void;
}

/** A hovered shape may have no matching place, and then counts as "no data". */
export interface HoverTarget {
  place: Place | null;
}
