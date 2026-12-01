import { type AgencyStatsResponse, STATS_DAYS } from "@iran-pass/shared";
import { useId, useState } from "react";

import { INPUT } from "~/components/admin/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { formatDate, formatNumber, formatPercent } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { useAgencyData } from "~/lib/agency-api";
import { getClickRate, groupStats, type StatsTotal, sumStats } from "~/lib/sponsorships";

import { AgencyQuery, Table } from "./ui";

type Days = AgencyStatsResponse["days"];

export function StatsReport() {
  const { t } = useAgencyText();
  const locale = useLocale();
  const id = useId();
  const [days, setDays] = useState<Days>(30);
  const { result, reload } = useAgencyData<AgencyStatsResponse>(
    `/stats?days=${days}&lang=${locale}`,
  );

  return (
    <section className="mt-12">
      <h2 className="text-2xl font-bold">{t("stats.title")}</h2>
      <p className="mt-2 mb-4 text-sm text-muted">{t("stats.note")}</p>
      <div className="mb-6 max-w-xs">
        <label htmlFor={id}>{t("stats.period")}</label>
        <select
          id={id}
          value={days}
          onChange={(event) => setDays(Number(event.target.value) as Days)}
          className={INPUT}
        >
          {STATS_DAYS.map((value) => (
            <option key={value} value={value}>
              {t("stats.days", { formatted: formatNumber(locale, value) })}
            </option>
          ))}
        </select>
      </div>
      <AgencyQuery result={result} reload={reload}>
        {(stats) => <Report stats={stats} />}
      </AgencyQuery>
    </section>
  );
}

function Report({ stats: { rows, countries } }: { stats: AgencyStatsResponse }) {
  const { t } = useAgencyText();
  const locale = useLocale();
  const id = useId();
  const [country, setCountry] = useState("");
  if (rows.length === 0) return <p>{t("stats.empty")}</p>;

  const headings = [t("stats.impressions"), t("stats.clicks"), t("stats.ctr")];
  const names = new Map(countries.map(({ iso2, name }) => [iso2, name]));
  // The chosen country may have nothing in another period.
  const chosen = names.has(country) ? country : "";
  const visible = chosen ? rows.filter(({ countryIso2 }) => countryIso2 === chosen) : rows;

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="min-w-0">
        <h3 className="mb-3 text-lg font-bold">{t("stats.byCountry")}</h3>
        <Table caption={t("stats.byCountry")} headings={[t("stats.country"), ...headings]}>
          {groupStats(rows, "countryIso2").map(({ key, ...total }) => (
            <StatsRow key={key} label={names.get(key) ?? key} total={total} />
          ))}
          <StatsRow label={t("stats.total")} total={sumStats(rows)} />
        </Table>
      </section>
      <section className="min-w-0">
        <h3 className="mb-3 text-lg font-bold">{t("stats.byDay")}</h3>
        {countries.length > 1 && (
          <div className="mb-3 max-w-xs">
            <label htmlFor={id}>{t("stats.country")}</label>
            <select
              id={id}
              value={chosen}
              onChange={(event) => setCountry(event.target.value)}
              className={INPUT}
            >
              <option value="">{t("stats.allCountries")}</option>
              {countries.map(({ iso2, name }) => (
                <option key={iso2} value={iso2}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        )}
        <Table caption={t("stats.byDay")} headings={[t("stats.date"), ...headings]}>
          {groupStats(visible, "date").map(({ key, ...total }) => (
            // Noon in Tehran, so that it is the same day there.
            <StatsRow
              key={key}
              label={formatDate(locale, new Date(`${key}T12:00:00+03:30`))}
              total={total}
            />
          ))}
        </Table>
      </section>
    </div>
  );
}

function StatsRow({ label, total }: { label: string; total: StatsTotal }) {
  const locale = useLocale();
  const rate = getClickRate(total);
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{formatNumber(locale, total.impressions)}</td>
      <td>{formatNumber(locale, total.clicks)}</td>
      <td>{rate === null ? "—" : formatPercent(locale, rate)}</td>
    </tr>
  );
}
