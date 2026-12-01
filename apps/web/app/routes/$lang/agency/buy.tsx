import {
  type Currency,
  MAX_ORDER_ITEMS,
  type OrderRequest,
  type OrderResponse,
  PAYMENT_DUE_HOURS,
  type SlotsResponse,
  type SponsorCountry,
} from "@iran-pass/shared";
import { useId, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { BUTTON, INPUT, PRIMARY_BUTTON } from "~/components/admin/ui";
import { AgencyError, AgencyQuery } from "~/components/agency/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { formatDate, formatNumber } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { agencyRequest, useAgency, useAgencyData } from "~/lib/agency-api";
import { agencyPath } from "~/lib/site-paths";
import { formatMoney, formatMonths, formatSlot } from "~/lib/sponsorships";

type OrderItem = OrderRequest["items"][number] & { amount: number; currency: Currency };

const isSameSlot = (
  a: Pick<OrderItem, "countryIso2" | "position">,
  b: Pick<OrderItem, "countryIso2" | "position">,
) => a.countryIso2 === b.countryIso2 && a.position === b.position;

export default function Buy() {
  const { t } = useAgencyText();
  const { agency } = useAgency();
  const locale = useLocale();
  const { result, reload } = useAgencyData<SponsorCountry[]>(`/slots/countries?lang=${locale}`);
  const [items, setItems] = useState<OrderItem[]>([]);

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("buy.title")}</h1>
      {agency.status !== "VERIFIED" ? (
        <p>{t("buy.notVerified")}</p>
      ) : (
        <AgencyQuery result={result} reload={reload}>
          {(countries) =>
            countries.length === 0 ? (
              <p>{t("buy.noCountries")}</p>
            ) : (
              <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <Choose
                  countries={countries}
                  items={items}
                  onAdd={(item) => setItems([...items, item])}
                />
                <Order countries={countries} items={items} onChange={setItems} />
              </div>
            )
          }
        </AgencyQuery>
      )}
    </>
  );
}

interface ChooseProps {
  countries: SponsorCountry[];
  items: OrderItem[];
  onAdd: (item: OrderItem) => void;
}

function Choose({ countries, items, onAdd }: ChooseProps) {
  const { t } = useAgencyText();
  const id = useId();
  // In the address, so that renewal links can open a country.
  const [params, setParams] = useSearchParams();
  const param = params.get("country");
  const iso2 = countries.some((country) => country.iso2 === param) ? param : null;

  return (
    <div className="min-w-0">
      <label htmlFor={id}>{t("buy.country")}</label>
      <select
        id={id}
        value={iso2 ?? ""}
        onChange={(event) =>
          setParams({ country: event.target.value }, { replace: true, preventScrollReset: true })
        }
        className={INPUT}
      >
        <option value="" disabled>
          {t("buy.chooseCountry")}
        </option>
        {countries.map((country) => (
          <option key={country.iso2} value={country.iso2}>
            {country.name} ({t(`tier.${country.tier}`)})
          </option>
        ))}
      </select>
      {iso2 && <Slots key={iso2} iso2={iso2} items={items} onAdd={onAdd} />}
    </div>
  );
}

function Slots({ iso2, items, onAdd }: Omit<ChooseProps, "countries"> & { iso2: string }) {
  const locale = useLocale();
  const { result, reload } = useAgencyData<SlotsResponse>(
    `/slots/available?country=${iso2}&lang=${locale}`,
  );
  return (
    <div className="mt-6">
      <AgencyQuery result={result} reload={reload}>
        {(data) => <SlotForm data={data} items={items} onAdd={onAdd} />}
      </AgencyQuery>
    </div>
  );
}

const CHOICE =
  "flex min-h-11 items-center gap-3 rounded-lg border border-line/60 px-4 py-2 has-checked:border-accent has-checked:bg-raised has-disabled:opacity-60";

type SlotFormProps = Omit<ChooseProps, "countries"> & { data: SlotsResponse };

function SlotForm({ data: { country, slots, prices }, items, onAdd }: SlotFormProps) {
  const { t } = useAgencyText();
  const locale = useLocale();
  const id = useId();
  const [position, setPosition] = useState<number | null>(null);
  const [priceKey, setPriceKey] = useState("");

  if (slots.length === 0) return <p>{t("buy.noSlots")}</p>;

  const isInOrder = (slot: number) =>
    items.some((item) => isSameSlot(item, { countryIso2: country.iso2, position: slot }));
  const slot = slots.find((candidate) => candidate.position === position);
  const chosen = slot && !isInOrder(slot.position) ? slot : undefined;
  // One order has one currency.
  const orderCurrency = items[0]?.currency;
  const offers = prices
    .filter(
      ({ isFeatured, currency }) =>
        isFeatured === chosen?.isFeatured && (!orderCurrency || currency === orderCurrency),
    )
    .map((price) => ({ ...price, key: `${price.currency}-${price.months}` }));
  const offer = offers.find(({ key }) => key === priceKey);

  function describeState({ state, availableFrom }: SlotsResponse["slots"][number]) {
    const date = availableFrom ? formatDate(locale, new Date(availableFrom)) : null;
    if (state === "free") return t("buy.state.free");
    if (state === "renewal") return t("buy.state.renewal", { date });
    return date ? t("buy.state.takenUntil", { date }) : t("buy.state.taken");
  }

  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="mb-2">{t("buy.slot")}</legend>
        <div className="space-y-2">
          {slots.map((candidate) => (
            <label key={candidate.position} className={CHOICE}>
              <input
                type="radio"
                name={`${id}-slot`}
                disabled={candidate.state === "taken" || isInOrder(candidate.position)}
                checked={chosen?.position === candidate.position}
                onChange={() => setPosition(candidate.position)}
                className="size-5 shrink-0"
              />
              <span>
                <span className="font-bold">{formatSlot(t, locale, candidate.position)}</span>{" "}
                <span className="block text-sm text-muted">{describeState(candidate)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {chosen && (
        <fieldset>
          <legend className="mb-2">{t("buy.duration")}</legend>
          {orderCurrency && <p className="mb-2 text-sm text-muted">{t("buy.currencyNote")}</p>}
          {offers.length === 0 && <p>{t("buy.noPrice")}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            {offers.map(({ key, months, currency, amount }) => (
              <label key={key} className={CHOICE}>
                <input
                  type="radio"
                  name={`${id}-price`}
                  checked={priceKey === key}
                  onChange={() => setPriceKey(key)}
                  className="size-5 shrink-0"
                />
                <span>
                  {formatMonths(t, locale, months)}{" "}
                  <span className="block font-bold">
                    {formatMoney(t, locale, amount, currency)}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <button
        type="button"
        disabled={!chosen || !offer || items.length >= MAX_ORDER_ITEMS}
        onClick={() => {
          if (!chosen || !offer) return;
          const { months, amount, currency } = offer;
          onAdd({
            countryIso2: country.iso2,
            position: chosen.position,
            months,
            amount,
            currency,
          });
          setPosition(null);
        }}
        className={BUTTON}
      >
        {t("buy.add")}
      </button>
    </div>
  );
}

interface OrderProps {
  countries: SponsorCountry[];
  items: OrderItem[];
  onChange: (items: OrderItem[]) => void;
}

function Order({ countries, items, onChange }: OrderProps) {
  const { t } = useAgencyText();
  const locale = useLocale();
  const navigate = useNavigate();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const currency = items[0]?.currency;

  async function submit() {
    if (!currency) return;
    setIsBusy(true);
    setError(null);
    const request: OrderRequest = {
      currency,
      items: items.map(({ countryIso2, position, months }) => ({ countryIso2, position, months })),
    };
    try {
      const { redirectUrl } = await agencyRequest<OrderResponse>("POST", "/sponsorships", request);
      if (redirectUrl) window.location.assign(redirectUrl);
      else await navigate(agencyPath(locale, "payments"));
    } catch (problem) {
      setError(problem);
      setIsBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line/60 bg-surface p-5">
      <h2 className="mb-4 text-xl font-bold">{t("buy.order")}</h2>
      {!currency ? (
        <p className="text-muted">{t("buy.emptyOrder")}</p>
      ) : (
        <>
          <ul className="space-y-4">
            {items.map((item) => {
              const { countryIso2, position, months, amount } = item;
              const name = countries.find(({ iso2 }) => iso2 === countryIso2)?.name ?? countryIso2;
              return (
                <li key={`${countryIso2}-${position}`} className="border-b border-line/40 pb-3">
                  <p className="font-bold">{name}</p>
                  <p className="text-sm text-muted">
                    {formatSlot(t, locale, position)}, {formatMonths(t, locale, months)}
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <span>{formatMoney(t, locale, amount, currency)}</span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setError(null);
                        onChange(items.filter((other) => !isSameSlot(other, item)));
                      }}
                      className="min-h-11 cursor-pointer text-sm underline underline-offset-4"
                    >
                      {t("buy.remove")}
                      <span className="sr-only">
                        : {name}, {formatSlot(t, locale, position)}
                      </span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="my-4 flex justify-between gap-3 font-bold">
            <span>{t("buy.total")}</span>
            <span>
              {formatMoney(
                t,
                locale,
                items.reduce((total, { amount }) => total + amount, 0),
                currency,
              )}
            </span>
          </p>
          <p className="mb-4 text-sm text-muted">
            {t("buy.dueNote", { hours: formatNumber(locale, PAYMENT_DUE_HOURS) })}
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void submit()}
            className={PRIMARY_BUTTON}
          >
            {t("buy.submit")}
          </button>
        </>
      )}
      <AgencyError error={error} />
    </section>
  );
}
