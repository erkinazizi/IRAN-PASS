import type { Sponsorship } from "@iran-pass/shared";
import { Link } from "react-router";

import { Notice } from "~/components/admin/ui";
import { StatsReport } from "~/components/agency/StatsReport";
import { AgencyQuery, Table } from "~/components/agency/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { formatDate } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { useAgencyData } from "~/lib/agency-api";
import { agencyPath } from "~/lib/site-paths";
import { findEndingSoon, formatMonths, formatSlot, getSponsorshipState } from "~/lib/sponsorships";

export default function Overview() {
  const { t } = useAgencyText();
  const locale = useLocale();
  const { result, reload } = useAgencyData<Sponsorship[]>(`/sponsorships?lang=${locale}`);

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("overview.title")}</h1>
      <AgencyQuery result={result} reload={reload}>
        {(sponsorships) => <Slots sponsorships={sponsorships} />}
      </AgencyQuery>
      <StatsReport />
    </>
  );
}

function Slots({ sponsorships }: { sponsorships: Sponsorship[] }) {
  const { t } = useAgencyText();
  const locale = useLocale();
  const now = new Date();
  const buyPath = agencyPath(locale, "buy");
  const date = (value: string) => formatDate(locale, new Date(value));

  if (sponsorships.length === 0) {
    return (
      <p>
        {t("overview.empty")}{" "}
        <Link to={buyPath} className="underline underline-offset-4">
          {t("nav.buy")}
        </Link>
      </p>
    );
  }
  return (
    <>
      <div className="mb-6 space-y-3 empty:hidden">
        {findEndingSoon(sponsorships, now).map(({ id, countryIso2, countryName, endsAt }) => (
          <Notice key={id}>
            {t("overview.renew", { country: countryName, date: date(endsAt) })}{" "}
            <Link to={`${buyPath}?country=${countryIso2}`} className="underline underline-offset-4">
              {t("overview.renewLink")}
              <span className="sr-only">: {countryName}</span>
            </Link>
          </Notice>
        ))}
        {sponsorships
          .filter((sponsorship) => getSponsorshipState(sponsorship, now) === "HIDDEN")
          .map(({ id, countryName }) => (
            <Notice key={id}>{t("overview.hidden", { country: countryName })}</Notice>
          ))}
      </div>
      <Table
        caption={t("overview.title")}
        headings={[
          t("overview.country"),
          t("overview.slot"),
          t("overview.period"),
          t("overview.status"),
        ]}
      >
        {sponsorships.map((sponsorship) => {
          const state = getSponsorshipState(sponsorship, now);
          return (
            <tr key={sponsorship.id}>
              <th scope="row">{sponsorship.countryName}</th>
              <td>{formatSlot(t, locale, sponsorship.position)}</td>
              <td>
                {state === "PENDING_PAYMENT"
                  ? t("overview.unpaidPeriod", {
                      months: formatMonths(t, locale, sponsorship.months),
                    })
                  : t("overview.dates", {
                      start: date(sponsorship.startsAt),
                      end: date(sponsorship.endsAt),
                    })}
              </td>
              <td>{t(`sponsorshipStatus.${state}`)}</td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
