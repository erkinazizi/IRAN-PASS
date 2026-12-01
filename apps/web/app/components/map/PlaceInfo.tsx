import { useTranslation } from "react-i18next";

import { categoryOf } from "~/lib/categories";
import type { Place } from "~/lib/places";

import { CategoryIcon } from "./CategorySymbol";

/** The available Western Sahara flag belongs to one side of the dispute, so none is shown. */
const WITHOUT_FLAG = new Set(["EH"]);

/** Decorative: always shown next to the place's name. */
export function PlaceFlag({ place }: { place: Pick<Place, "iso2"> }) {
  if (!place.iso2 || WITHOUT_FLAG.has(place.iso2)) {
    return <span aria-hidden className="h-4 w-6 shrink-0 rounded-sm bg-raised" />;
  }
  return (
    <img
      src={`/flags/${place.iso2}.svg`}
      alt=""
      loading="lazy"
      className="h-4 w-6 shrink-0 rounded-sm object-cover"
    />
  );
}

/** Icon and exact status. A map shape that matches no place has no data. */
export function PlaceStatus({ place }: { place: Pick<Place, "status"> | null }) {
  const { t } = useTranslation();
  const category = categoryOf(place);

  return (
    <span className="flex items-center gap-2">
      <CategoryIcon category={category} />
      {place?.status ? t(`status.${place.status}`) : t(`categories.${category}`)}
    </span>
  );
}
