import type { ChangesListResponse, ChangesResponse } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { ChangeList } from "~/components/ui/change-list";
import { formatPeriod } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { changesListUrl, changesUrl } from "~/lib/api";
import { useResource } from "~/lib/resource";
import { changesPath } from "~/lib/site-paths";

const MAX_ITEMS = 6;

/**
 * The newest changes, or nothing if there are none or they fail to load: the rest of the page works
 * without them. Loaded on demand, because it is below the map.
 */
export default function LatestChanges() {
  const locale = useLocale();
  const list = useResource<ChangesListResponse>(changesListUrl(locale));
  const latest = list.status === "ready" ? list.data.changes[0] : undefined;
  return latest && latest.changeCount > 0 ? <Changes slug={latest.slug} /> : null;
}

function Changes({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const locale = useLocale();
  const changes = useResource<ChangesResponse>(changesUrl(slug, locale));
  if (changes.status !== "ready") return null;

  return (
    <section className="mt-4">
      <h2 className="mb-4 text-2xl font-bold">
        {t("changes.latest")}: {formatPeriod(locale, slug)}
      </h2>
      <ChangeList items={changes.data.items.slice(0, MAX_ITEMS)} />
      <p className="mt-4">
        <Link to={changesPath(locale, slug)} className="underline underline-offset-4">
          {t("changes.seeAll")}
        </Link>
      </p>
    </section>
  );
}
