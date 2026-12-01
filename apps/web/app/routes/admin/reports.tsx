import type { AdminReport } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { ActionButton } from "~/components/admin/ActionButton";
import { AdminQuery } from "~/components/admin/AdminQuery";
import { useAgencyText } from "~/i18n/agency-text";
import { formatDate } from "~/i18n/format";
import { useSponsorsText } from "~/i18n/sponsors-text";
import { useAdminData } from "~/lib/admin-api";

export default function Reports() {
  const { t } = useTranslation("admin");
  const { t: tAgency } = useAgencyText();
  const { t: tSponsors } = useSponsorsText();
  const { result, reload } = useAdminData<AdminReport[]>("/reports");

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("reports.title")}</h1>
      <AdminQuery result={result} reload={reload}>
        {(reports) =>
          reports.length === 0 ? (
            <p>{t("reports.empty")}</p>
          ) : (
            <>
              <p className="mb-4">
                <Link to="/admin/agencies" className="underline underline-offset-4">
                  {t("reports.agencies")}
                </Link>
              </p>
              <div className="space-y-4">
                {reports.map(({ id, agency, reason, details, createdAt }) => (
                  <article key={id} className="rounded-xl border border-line/50 bg-surface p-4">
                    <h2 className="font-bold">
                      {agency.nameFa}{" "}
                      <span className="text-sm font-normal text-muted">
                        ({tAgency(`agencyStatus.${agency.status}`)})
                      </span>
                    </h2>
                    <p className="mt-2 text-sm text-muted">
                      {tSponsors(`report.reasons.${reason}`)}،{" "}
                      {formatDate("fa", new Date(createdAt))}
                    </p>
                    {/* Visitors can write in any language. */}
                    <p dir="auto" className="my-3 break-words whitespace-pre-line">
                      {details ?? t("reports.noDetails")}
                    </p>
                    <ActionButton
                      label={t("reports.resolve")}
                      subject={agency.nameFa}
                      message={t("reports.resolveConfirm")}
                      path={`/reports/${id}/resolve`}
                      onDone={reload}
                    />
                  </article>
                ))}
              </div>
            </>
          )
        }
      </AdminQuery>
    </>
  );
}
