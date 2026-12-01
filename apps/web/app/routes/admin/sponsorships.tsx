import type { AdminSponsorship } from "@iran-pass/shared";
import { useTranslation } from "react-i18next";

import { ActionButton } from "~/components/admin/ActionButton";
import { AdminQuery } from "~/components/admin/AdminQuery";
import { Notice } from "~/components/admin/ui";
import { Table } from "~/components/agency/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { formatDate } from "~/i18n/format";
import { useAdminData } from "~/lib/admin-api";
import { formatMonths, formatSlot, getSponsorshipState } from "~/lib/sponsorships";

export default function Sponsorships() {
  const { t } = useTranslation("admin");
  const { result, reload } = useAdminData<AdminSponsorship[]>("/sponsorships");

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("sponsorships.title")}</h1>
      <AdminQuery result={result} reload={reload}>
        {(sponsorships) =>
          sponsorships.length === 0 ? (
            <p>{t("sponsorships.empty")}</p>
          ) : (
            <SponsorshipTable sponsorships={sponsorships} reload={reload} />
          )
        }
      </AdminQuery>
    </>
  );
}

interface SponsorshipTableProps {
  sponsorships: AdminSponsorship[];
  reload: () => Promise<void>;
}

function SponsorshipTable({ sponsorships, reload }: SponsorshipTableProps) {
  const { t } = useTranslation("admin");
  const { t: tAgency } = useAgencyText();
  const now = new Date();
  const rows = sponsorships.map((row) => ({ ...row, state: getSponsorshipState(row, now) }));
  const date = (value: string) => formatDate("fa", new Date(value));

  return (
    <>
      {rows.some(({ state }) => state === "HIDDEN") && (
        <div className="mb-6">
          <Notice>{t("sponsorships.hidden")}</Notice>
        </div>
      )}
      <Table
        caption={t("sponsorships.title")}
        headings={[
          t("sponsorships.agency"),
          t("sponsorships.country"),
          t("sponsorships.slot"),
          t("sponsorships.period"),
          t("sponsorships.status"),
          t("sponsorships.actions"),
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id}>
            <th scope="row">{row.agency.nameFa}</th>
            <td>{row.countryName}</td>
            <td>{formatSlot(tAgency, "fa", row.position)}</td>
            <td>
              {row.state === "PENDING_PAYMENT"
                ? formatMonths(tAgency, "fa", row.months)
                : t("sponsorships.dates", { start: date(row.startsAt), end: date(row.endsAt) })}
            </td>
            <td>
              {tAgency(`sponsorshipStatus.${row.state}`)}
              {row.state === "ACTIVE" && row.agency.status !== "VERIFIED" && (
                <span className="block text-accent">{t("sponsorships.agencyHidden")}</span>
              )}
            </td>
            <td>
              {row.status === "ACTIVE" && row.state !== "EXPIRED" && (
                <ActionButton
                  label={t("sponsorships.cancel")}
                  subject={`${row.agency.nameFa}، ${row.countryName}`}
                  message={t("sponsorships.cancelConfirm", {
                    name: row.agency.nameFa,
                    country: row.countryName,
                  })}
                  path={`/sponsorships/${row.id}/cancel`}
                  onDone={reload}
                />
              )}
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
