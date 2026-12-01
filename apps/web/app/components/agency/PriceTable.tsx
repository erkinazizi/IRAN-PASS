import { type PricesResponse, SLOT_TIERS, SPONSORSHIP_MONTHS } from "@iran-pass/shared";

import { useAgencyText } from "~/i18n/agency-text";
import { useLocale } from "~/i18n/use-locale";
import { pricesUrl } from "~/lib/api";
import { useResource } from "~/lib/resource";
import { formatMoney, formatMonths } from "~/lib/sponsorships";

import { Table } from "./ui";

/** Prices come from the database. Only those that can be paid right now are shown. */
export function PriceTable() {
  const { t } = useAgencyText();
  const locale = useLocale();
  const result = useResource<PricesResponse>(pricesUrl);

  if (result.status === "loading") return <p role="status">{t("loading")}</p>;
  if (result.status !== "ready") return <p role="alert">{t("prices.error")}</p>;
  const { prices } = result.data;
  if (prices.length === 0) return <p>{t("prices.none")}</p>;

  const rows = SLOT_TIERS.flatMap((tier) => [
    { tier, isFeatured: true },
    { tier, isFeatured: false },
  ]);
  return (
    <Table
      caption={t("prices.caption")}
      headings={[
        t("prices.tier"),
        t("prices.type"),
        ...SPONSORSHIP_MONTHS.map((months) => formatMonths(t, locale, months)),
      ]}
    >
      {rows.map(({ tier, isFeatured }) => (
        <tr key={`${tier}-${isFeatured}`}>
          <th scope="row">{t(`tier.${tier}`)}</th>
          <td>{isFeatured ? t("featured") : t("normal")}</td>
          {SPONSORSHIP_MONTHS.map((months) => {
            const matching = prices.filter(
              (price) =>
                price.tier === tier && price.isFeatured === isFeatured && price.months === months,
            );
            return (
              <td key={months} className="whitespace-nowrap">
                {matching.length === 0
                  ? "—"
                  : matching.map(({ currency, amount }) => (
                      <span key={currency} className="block">
                        {formatMoney(t, locale, amount, currency)}
                      </span>
                    ))}
              </td>
            );
          })}
        </tr>
      ))}
    </Table>
  );
}
