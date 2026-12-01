import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import type { Breadcrumb } from "~/lib/seo";

/** The last item is the current page. */
export function Breadcrumbs({ items }: { items: readonly Breadcrumb[] }) {
  const { t } = useTranslation();

  return (
    <nav aria-label={t("breadcrumbs.label")} className="mb-6 text-sm">
      <ol className="flex flex-wrap gap-2">
        {items.map(({ name, path }, index) =>
          index === items.length - 1 ? (
            <li key={path} aria-current="page" className="text-muted">
              {name}
            </li>
          ) : (
            <li key={path} className="flex gap-2">
              <Link to={path} className="underline underline-offset-4">
                {name}
              </Link>
              <span aria-hidden>/</span>
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}
