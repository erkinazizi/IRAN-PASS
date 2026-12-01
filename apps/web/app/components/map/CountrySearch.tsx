import { type KeyboardEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";

import type { Place } from "~/lib/places";
import { searchPlaces } from "~/lib/search";

import { PlaceFlag, PlaceStatus } from "./PlaceInfo";

interface CountrySearchProps {
  places: readonly Place[];
  onSelect: (id: string) => void;
}

/** An ARIA combobox: focus stays in the input while the arrow keys move through the results. */
export function CountrySearch({ places, onSelect }: CountrySearchProps) {
  const { t } = useTranslation();
  const listId = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const results = searchPlaces(places, text);
  // While the places are still loading, no match means nothing.
  const hasQuery = places.length > 0 && text.trim() !== "";
  const expanded = open && results.length > 0;
  const active = expanded ? results[activeIndex] : undefined;
  const optionId = (place: Place) => `${listId}-${place.id}`;

  function choose(place: Place) {
    setText("");
    setOpen(false);
    onSelect(place.id);
  }

  function handleKeyDown(event: KeyboardEvent) {
    // Enter may be confirming text in an input method editor.
    if (event.nativeEvent.isComposing) return;

    if (event.key === "Escape" && open) {
      setOpen(false);
    } else if (event.key === "Enter" && active) {
      choose(active);
    } else if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.length > 0) {
      const step = event.key === "ArrowDown" ? 1 : -1;
      setOpen(true);
      setActiveIndex(expanded ? (activeIndex + step + results.length) % results.length : 0);
    } else {
      return;
    }
    event.preventDefault();
  }

  return (
    <div className="relative w-full sm:max-w-xs xl:max-w-none">
      <input
        type="text"
        role="combobox"
        aria-label={t("search.label")}
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active && optionId(active)}
        placeholder={t("search.placeholder")}
        autoComplete="off"
        // Both languages can be typed on either page. The placeholder follows the page.
        dir={text ? "auto" : undefined}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setActiveIndex(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        className="min-h-11 w-full rounded-full border border-line bg-surface px-4 text-start placeholder:text-muted"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={t("search.results")}
        hidden={!expanded}
        className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-line bg-surface shadow-xl"
      >
        {results.map((place, index) => (
          <li
            key={place.id}
            id={optionId(place)}
            role="option"
            aria-selected={index === activeIndex}
            // Keeps focus in the input, so the list does not close before the click.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(place)}
            className="flex min-h-11 cursor-pointer items-center gap-3 px-4 text-sm hover:bg-raised aria-selected:bg-raised"
          >
            <PlaceFlag place={place} />
            <span className="grow">{place.name}</span>
            <PlaceStatus place={place} />
          </li>
        ))}
      </ul>
      <p role="status" className={open && hasQuery && !results.length ? "mt-2 text-sm" : "sr-only"}>
        {open && hasQuery && !results.length && t("search.noResults")}
      </p>
    </div>
  );
}
