import { Link } from "react-router";

import { PlaceFlag } from "~/components/map/PlaceInfo";
import { useLocale } from "~/i18n/use-locale";
import type { CountryLink } from "~/lib/country-pages.server";
import { countryPath } from "~/lib/site-paths";

export function CountryLinks({ countries }: { countries: readonly CountryLink[] }) {
  const locale = useLocale();

  return (
    <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
      {countries.map((country) => (
        <li key={country.iso2}>
          <Link
            to={countryPath(locale, country.slug)}
            className="flex min-h-11 items-center gap-3 underline decoration-line underline-offset-4 hover:decoration-ink"
          >
            <PlaceFlag place={country} />
            {country.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
