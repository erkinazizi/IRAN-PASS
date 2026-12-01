import type { AdminAgency } from "@iran-pass/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { ActionButton } from "~/components/admin/ActionButton";
import { AdminQuery } from "~/components/admin/AdminQuery";
import { useAgencyText } from "~/i18n/agency-text";
import { formatDate, formatNumber } from "~/i18n/format";
import { useAdminData } from "~/lib/admin-api";
import { API_URL } from "~/lib/api";

export default function Agencies() {
  const { t } = useTranslation("admin");
  const { result, reload } = useAdminData<AdminAgency[]>("/agencies");

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("agencies.title")}</h1>
      <AdminQuery result={result} reload={reload}>
        {(agencies) =>
          agencies.length === 0 ? (
            <p>{t("agencies.empty")}</p>
          ) : (
            <div className="space-y-4">
              {agencies.map((agency) => (
                <AgencyCard key={agency.id} agency={agency} reload={reload} />
              ))}
            </div>
          )
        }
      </AdminQuery>
    </>
  );
}

interface AgencyCardProps {
  agency: AdminAgency;
  reload: () => Promise<void>;
}

function AgencyCard({ agency, reload }: AgencyCardProps) {
  const { t } = useTranslation("admin");
  const { t: tAgency } = useAgencyText();
  const { id, nameFa, nameEn, status, revision, missing, openReports, verifiedAt } = agency;
  const action = { subject: nameFa, onDone: reload };
  const path = `/agencies/${id}`;

  return (
    <article className="rounded-xl border border-line/50 bg-surface p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="font-bold">
          {nameFa}{" "}
          <bdi lang="en" className="font-normal text-muted">
            {nameEn}
          </bdi>
        </h2>
        <span className="rounded-full border border-line px-3 py-1 text-xs">
          {tAgency(`agencyStatus.${status}`)}
        </span>
        {openReports > 0 && (
          <span className="rounded-full border border-accent px-3 py-1 text-xs text-accent">
            {t("agencies.reports", { formatted: formatNumber("fa", openReports) })}
          </span>
        )}
        {verifiedAt && (
          <span className="text-sm text-muted">
            {t("agencies.verifiedAt", { date: formatDate("fa", new Date(verifiedAt)) })}
          </span>
        )}
      </header>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3 [&_dt]:text-muted">
        <Detail label={t("agencies.website")}>
          {agency.websiteUrl && (
            <ExternalLink url={agency.websiteUrl}>{agency.websiteUrl}</ExternalLink>
          )}
        </Detail>
        <Detail label={t("agencies.licenseNumber")}>{agency.licenseNumber}</Detail>
        <Detail label={t("agencies.license")}>
          {agency.licenseDocUrl && (
            <ExternalLink url={API_URL + agency.licenseDocUrl}>
              {t("agencies.openFile")}
            </ExternalLink>
          )}
        </Detail>
        <Detail label={t("agencies.logo")}>
          {agency.logoUrl && (
            <ExternalLink url={API_URL + agency.logoUrl}>{t("agencies.openFile")}</ExternalLink>
          )}
        </Detail>
        <Detail label={t("agencies.email")}>{agency.email}</Detail>
        <Detail label={t("agencies.phone")}>{agency.phone}</Detail>
        <Detail label={t("agencies.telegram")}>{agency.telegram}</Detail>
        <Detail label={t("agencies.instagram")}>{agency.instagram}</Detail>
        <Detail label={t("agencies.city")}>{agency.city}</Detail>
        <Detail label={t("agencies.descriptionFa")}>{agency.descriptionFa}</Detail>
        <Detail label={t("agencies.descriptionEn")}>{agency.descriptionEn}</Detail>
      </dl>

      {status !== "VERIFIED" && missing.length > 0 && (
        <p className="mt-4 text-sm text-accent">
          {t("agencies.missing", {
            items: missing.map((item) => t(`agencies.missingItem.${item}`)).join("، "),
          })}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        {status !== "VERIFIED" && missing.length === 0 && (
          <ActionButton
            {...action}
            label={t("agencies.verify")}
            message={t("agencies.verifyConfirm", { name: nameFa })}
            path={`${path}/verify`}
            // What is on the screen. The API refuses if the agency has changed it since.
            body={{ revision }}
          />
        )}
        {status === "PENDING" && (
          <ActionButton
            {...action}
            label={t("agencies.reject")}
            message={t("agencies.rejectConfirm", { name: nameFa })}
            path={`${path}/reject`}
          />
        )}
        {status !== "SUSPENDED" && (
          <ActionButton
            {...action}
            label={t("agencies.suspend")}
            message={t("agencies.suspendConfirm", { name: nameFa })}
            path={`${path}/suspend`}
          />
        )}
      </div>
    </article>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  const { t } = useTranslation("admin");
  return (
    <div className="min-w-0">
      <dt>{label}</dt>
      <dd className="break-words">
        <bdi>{children || t("agencies.none")}</bdi>
      </dd>
    </div>
  );
}

function ExternalLink({ url, children }: { url: string; children: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="break-all underline underline-offset-4"
    >
      {children}
    </a>
  );
}
