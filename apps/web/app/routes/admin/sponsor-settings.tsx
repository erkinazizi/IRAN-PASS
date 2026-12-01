import {
  type AdminSponsorSettings,
  CURRENCIES,
  type Currency,
  SLOT_TIERS,
  type SlotTier,
  SPONSORSHIP_MONTHS,
  type SponsorshipPrice,
} from "@iran-pass/shared";
import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { AdminQuery } from "~/components/admin/AdminQuery";
import { BUTTON, ErrorText, INPUT } from "~/components/admin/ui";
import { Table } from "~/components/agency/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { adminRequest, useAdminData } from "~/lib/admin-api";
import { ApiError } from "~/lib/private-api";
import { normalizeForSearch } from "~/lib/search";
import { formatMonths } from "~/lib/sponsorships";

export default function SponsorSettings() {
  const { t } = useTranslation("admin");
  const { result, reload } = useAdminData<AdminSponsorSettings>("/sponsor-settings");

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("settings.title")}</h1>
      <AdminQuery result={result} reload={reload}>
        {({ prices, instructions, countries }) => (
          <div className="space-y-12">
            <Prices saved={prices} />
            <section>
              <h2 className="text-xl font-bold">{t("settings.instructions")}</h2>
              <p className="mt-2 mb-4 text-sm text-muted">{t("settings.instructionsNote")}</p>
              <div className="space-y-6">
                {CURRENCIES.map((currency) => (
                  <Instructions
                    key={currency}
                    currency={currency}
                    saved={instructions.find((entry) => entry.currency === currency)}
                  />
                ))}
              </div>
            </section>
            <Countries countries={countries} reload={reload} />
          </div>
        )}
      </AdminQuery>
    </>
  );
}

/** Saves a form and keeps track of it. Any change after that means it is not saved. */
function useSave(save: () => Promise<void>) {
  const [state, setState] = useState<"idle" | "busy" | "saved">("idle");
  const [error, setError] = useState<unknown>(null);

  async function run() {
    setState("busy");
    setError(null);
    try {
      await save();
      setState("saved");
    } catch (problem) {
      setError(problem);
      setState("idle");
    }
  }

  return {
    state,
    error,
    onChange: () => setState("idle"),
    onSubmit: (event: FormEvent) => {
      event.preventDefault();
      void run();
    },
  };
}

interface SaveResultProps {
  save: ReturnType<typeof useSave>;
  invalidText: string;
}

function SaveResult({ save: { state, error }, invalidText }: SaveResultProps) {
  const { t } = useTranslation("admin");
  if (state === "saved") {
    return (
      <p role="status" className="mt-3">
        {t("saved")}
      </p>
    );
  }
  if (error instanceof ApiError && error.status === 400) {
    return (
      <p role="alert" className="mt-3 font-bold text-accent">
        {invalidText}
      </p>
    );
  }
  return <ErrorText error={error} />;
}

type PriceOption = Omit<SponsorshipPrice, "amount">;

const PRICE_OPTIONS: PriceOption[] = CURRENCIES.flatMap((currency) =>
  SLOT_TIERS.flatMap((tier) =>
    [true, false].flatMap((isFeatured) =>
      SPONSORSHIP_MONTHS.map((months) => ({ currency, tier, isFeatured, months })),
    ),
  ),
);

const toKey = ({ currency, tier, isFeatured, months }: PriceOption) =>
  [currency, tier, isFeatured, months].join();

function Prices({ saved }: { saved: SponsorshipPrice[] }) {
  const { t } = useTranslation("admin");
  const { t: tAgency } = useAgencyText();
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(saved.map((price) => [toKey(price), String(price.amount)])),
  );
  const save = useSave(() =>
    adminRequest("PUT", "/sponsor-settings/prices", {
      prices: PRICE_OPTIONS.flatMap((option) => {
        const amount = amounts[toKey(option)];
        return amount ? [{ ...option, amount: Number(amount) }] : [];
      }),
    }),
  );

  return (
    <form onSubmit={save.onSubmit}>
      <h2 className="text-xl font-bold">{t("settings.prices")}</h2>
      <p className="mt-2 mb-4 text-sm text-muted">{t("settings.pricesNote")}</p>
      <fieldset disabled={save.state === "busy"} className="min-w-0 space-y-6">
        {CURRENCIES.map((currency) => (
          <section key={currency}>
            <h3 className="mb-2 font-bold">{tAgency(`currencyName.${currency}`)}</h3>
            <Table
              caption={`${t("settings.prices")}: ${tAgency(`currencyName.${currency}`)}`}
              headings={[
                tAgency("prices.tier"),
                tAgency("prices.type"),
                ...SPONSORSHIP_MONTHS.map((months) => formatMonths(tAgency, "fa", months)),
              ]}
            >
              {SLOT_TIERS.flatMap((tier) =>
                [true, false].map((isFeatured) => {
                  const type = isFeatured ? tAgency("featured") : tAgency("normal");
                  return (
                    <tr key={`${tier}-${isFeatured}`}>
                      <th scope="row">{tAgency(`tier.${tier}`)}</th>
                      <td>{type}</td>
                      {SPONSORSHIP_MONTHS.map((months) => {
                        const key = toKey({ currency, tier, isFeatured, months });
                        return (
                          <td key={months}>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={1e15}
                              step={1}
                              dir="ltr"
                              aria-label={`${tAgency(`currencyName.${currency}`)}، ${t(
                                "settings.priceLabel",
                                {
                                  tier: tAgency(`tier.${tier}`),
                                  type,
                                  months: formatMonths(tAgency, "fa", months),
                                },
                              )}`}
                              value={amounts[key] ?? ""}
                              onChange={(event) => {
                                setAmounts({ ...amounts, [key]: event.target.value });
                                save.onChange();
                              }}
                              className={`${INPUT} min-w-36`}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                }),
              )}
            </Table>
          </section>
        ))}
        <button type="submit" className={BUTTON}>
          {t("settings.savePrices")}
        </button>
      </fieldset>
      <SaveResult save={save} invalidText={t("settings.invalidPrices")} />
    </form>
  );
}

interface InstructionsProps {
  currency: Currency;
  saved: AdminSponsorSettings["instructions"][number] | undefined;
}

function Instructions({ currency, saved }: InstructionsProps) {
  const { t } = useTranslation("admin");
  const { t: tAgency } = useAgencyText();
  const id = useId();
  const [textFa, setTextFa] = useState(saved?.textFa ?? "");
  const [textEn, setTextEn] = useState(saved?.textEn ?? "");
  const save = useSave(() =>
    adminRequest("PUT", "/sponsor-settings/instructions", { currency, textFa, textEn }),
  );
  const name = tAgency(`currencyName.${currency}`);

  return (
    <form onSubmit={save.onSubmit}>
      <fieldset disabled={save.state === "busy"} className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-bold">{name}</legend>
        <div>
          <label htmlFor={`${id}-fa`}>{t("settings.textFa")}</label>
          <textarea
            id={`${id}-fa`}
            rows={4}
            maxLength={2000}
            value={textFa}
            onChange={(event) => {
              setTextFa(event.target.value);
              save.onChange();
            }}
            className={INPUT}
          />
        </div>
        <div>
          <label htmlFor={`${id}-en`}>{t("settings.textEn")}</label>
          <textarea
            id={`${id}-en`}
            rows={4}
            maxLength={2000}
            lang="en"
            dir="ltr"
            value={textEn}
            onChange={(event) => {
              setTextEn(event.target.value);
              save.onChange();
            }}
            className={INPUT}
          />
        </div>
        <div>
          <button type="submit" className={BUTTON}>
            {t("save")}
            <span className="sr-only">: {name}</span>
          </button>
        </div>
      </fieldset>
      <SaveResult save={save} invalidText={t("settings.invalidInstructions")} />
    </form>
  );
}

type Country = AdminSponsorSettings["countries"][number];

interface CountriesProps {
  countries: Country[];
  reload: () => Promise<void>;
}

const MAX_MATCHES = 20;

function Countries({ countries, reload }: CountriesProps) {
  const { t } = useTranslation("admin");
  const id = useId();
  const [search, setSearch] = useState("");
  const query = normalizeForSearch(search);
  const matches = countries
    .filter(({ nameFa, nameEn, iso2 }) =>
      [nameFa, nameEn, iso2].some((text) => normalizeForSearch(text).includes(query)),
    )
    .slice(0, MAX_MATCHES);

  return (
    <section>
      <h2 className="text-xl font-bold">{t("settings.countries")}</h2>
      <p className="mt-2 mb-4 text-sm text-muted">{t("settings.countriesNote")}</p>
      <div className="mb-4 max-w-sm">
        <label htmlFor={id}>{t("settings.search")}</label>
        <input
          id={id}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className={INPUT}
        />
      </div>
      {matches.length === 0 ? (
        <p role="status">{t("settings.noMatches")}</p>
      ) : (
        <div className="space-y-3">
          {matches.map((country) => (
            <CountryForm key={country.iso2} country={country} reload={reload} />
          ))}
        </div>
      )}
    </section>
  );
}

function CountryForm({ country, reload }: { country: Country; reload: () => Promise<void> }) {
  const { t } = useTranslation("admin");
  const { t: tAgency } = useAgencyText();
  const id = useId();
  const { iso2, nameFa } = country;
  const [tier, setTier] = useState<SlotTier>(country.tier);
  const [slots, setSlots] = useState(String(country.maxSponsorSlots));
  const save = useSave(async () => {
    await adminRequest("PATCH", `/countries/${iso2}`, { tier, maxSponsorSlots: Number(slots) });
    await reload();
  });

  return (
    <form onSubmit={save.onSubmit} className="rounded-xl border border-line/50 bg-surface p-4">
      <fieldset disabled={save.state === "busy"} className="flex flex-wrap items-end gap-3">
        <legend className="sr-only">{nameFa}</legend>
        <p aria-hidden className="w-full font-bold sm:w-56">
          {nameFa}
        </p>
        <div>
          <label htmlFor={`${id}-tier`} className="text-sm">
            {t("settings.tier")}
          </label>
          <select
            id={`${id}-tier`}
            value={tier}
            onChange={(event) => {
              setTier(event.target.value as SlotTier);
              save.onChange();
            }}
            className={INPUT}
          >
            {SLOT_TIERS.map((value) => (
              <option key={value} value={value}>
                {tAgency(`tier.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-slots`} className="text-sm">
            {t("settings.slots")}
          </label>
          <input
            id={`${id}-slots`}
            type="number"
            required
            min={0}
            max={20}
            step={1}
            dir="ltr"
            value={slots}
            onChange={(event) => {
              setSlots(event.target.value);
              save.onChange();
            }}
            className={INPUT}
          />
        </div>
        <button type="submit" className={BUTTON}>
          {t("save")}
          <span className="sr-only">: {nameFa}</span>
        </button>
      </fieldset>
      <SaveResult save={save} invalidText={t("error")} />
    </form>
  );
}
