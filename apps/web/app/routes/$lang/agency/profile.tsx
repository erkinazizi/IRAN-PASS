import {
  AGENCY_LANGUAGES,
  type AgencyProfile,
  DOCUMENT_TYPES,
  LOCALES,
  LOGO_TYPES,
  MAX_DOCUMENT_BYTES,
  MAX_LOGO_BYTES,
  REVIEWED_AGENCY_FIELDS,
} from "@iran-pass/shared";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { INPUT, Notice, PRIMARY_BUTTON } from "~/components/admin/ui";
import { FileUpload } from "~/components/agency/FileUpload";
import { AgencyError } from "~/components/agency/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { useSponsorsText } from "~/i18n/sponsors-text";
import { agencyRequest, useAgency } from "~/lib/agency-api";

type TextField = Exclude<keyof AgencyProfile, "languages" | "locale">;

export default function Profile() {
  const { t } = useAgencyText();
  const { agency, reload } = useAgency();
  const confirmText = agency.status === "VERIFIED" ? t("profile.confirm") : undefined;

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("profile.title")}</h1>
      {agency.status === "VERIFIED" && <Notice>{t("profile.reviewWarning")}</Notice>}
      <section className="mt-8">
        <h2 className="mb-4 text-xl font-bold">{t("files.title")}</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <FileUpload
            label={t("files.logo")}
            path="/logo"
            types={LOGO_TYPES}
            maxBytes={MAX_LOGO_BYTES}
            currentUrl={agency.logoUrl}
            confirmText={confirmText}
            onUploaded={reload}
          />
          <FileUpload
            label={t("files.license")}
            note={t("files.licenseNote")}
            path="/documents"
            types={DOCUMENT_TYPES}
            maxBytes={MAX_DOCUMENT_BYTES}
            currentUrl={agency.licenseDocUrl}
            confirmText={confirmText}
            onUploaded={reload}
          />
        </div>
      </section>
      <ProfileForm confirmText={confirmText} />
    </>
  );
}

function ProfileForm({ confirmText }: { confirmText: string | undefined }) {
  const { t } = useAgencyText();
  const { t: tSite } = useTranslation();
  const { t: tSponsors } = useSponsorsText();
  const { agency, reload } = useAgency();
  const id = useId();
  const [values, setValues] = useState<AgencyProfile>(agency);
  const [isBusy, setIsBusy] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);

  function change(update: Partial<AgencyProfile>) {
    setValues((previous) => ({ ...previous, ...update }));
    setIsSaved(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    // Only what the form shows: the agency has more than its profile.
    const { languages, locale } = values;
    const text = (field: TextField) => values[field]?.trim() || null;
    const profile: AgencyProfile = {
      nameFa: text("nameFa") ?? "",
      nameEn: text("nameEn") ?? "",
      websiteUrl: text("websiteUrl"),
      phone: text("phone"),
      telegram: text("telegram"),
      instagram: text("instagram"),
      city: text("city"),
      licenseNumber: text("licenseNumber"),
      descriptionFa: text("descriptionFa"),
      descriptionEn: text("descriptionEn"),
      languages,
      locale,
    };
    const needsReview = REVIEWED_AGENCY_FIELDS.some((field) => profile[field] !== agency[field]);
    if (needsReview && confirmText && !window.confirm(confirmText)) return;

    setIsBusy(true);
    setError(null);
    try {
      await agencyRequest("PUT", "/me", profile);
      setIsSaved(true);
      await reload();
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }

  const field = (
    name: TextField,
    options: { lang?: "fa" | "en"; type?: "url" | "tel"; max?: number; isLong?: boolean } = {},
  ) => {
    const { lang, type = "text", max = 100, isLong = false } = options;
    const shared = {
      id: `${id}-${name}`,
      lang,
      dir: lang === "fa" ? "rtl" : lang === "en" || type !== "text" ? "ltr" : "auto",
      maxLength: max,
      value: values[name] ?? "",
      onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
      className: INPUT,
    };
    return (
      <div>
        <label htmlFor={shared.id}>{t(`profile.${name}`)}</label>
        {isLong ? (
          <textarea rows={3} {...shared} />
        ) : (
          <input type={type} required={name === "nameFa" || name === "nameEn"} {...shared} />
        )}
      </div>
    );
  };

  return (
    <form onSubmit={(event) => void save(event)} className="mt-10">
      <fieldset disabled={isBusy} className="space-y-8">
        <Group title={t("profile.publicTitle")}>
          {field("nameFa", { lang: "fa" })}
          {field("nameEn", { lang: "en" })}
          {field("websiteUrl", { type: "url", max: 500 })}
          <div className="max-sm:hidden" />
          {field("descriptionFa", { lang: "fa", max: 300, isLong: true })}
          <div>
            {field("descriptionEn", { lang: "en", max: 300, isLong: true })}
            {!values.descriptionEn?.trim() && (
              <p className="text-sm text-accent">{t("profile.missingEn")}</p>
            )}
          </div>
          <fieldset className="sm:col-span-2">
            <legend className="mb-2">{t("profile.languages")}</legend>
            <div className="flex flex-wrap gap-x-6">
              {AGENCY_LANGUAGES.map((language) => (
                <label key={language} className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={values.languages.includes(language)}
                    onChange={(event) =>
                      change({
                        // Always in the same order.
                        languages: AGENCY_LANGUAGES.filter((other) =>
                          other === language
                            ? event.target.checked
                            : values.languages.includes(other),
                        ),
                      })
                    }
                    className="size-5"
                  />
                  {tSponsors(`language.${language}`)}
                </label>
              ))}
            </div>
          </fieldset>
        </Group>
        <Group title={t("profile.privateTitle")}>
          {field("licenseNumber")}
          {field("city")}
          {field("phone", { type: "tel", max: 50 })}
          {field("telegram")}
          {field("instagram")}
          <div>
            <label htmlFor={`${id}-locale`}>{t("profile.locale")}</label>
            <select
              id={`${id}-locale`}
              value={values.locale}
              onChange={(event) =>
                change({ locale: event.target.value as AgencyProfile["locale"] })
              }
              className={INPUT}
            >
              {LOCALES.map((locale) => (
                <option key={locale} value={locale} lang={locale}>
                  {tSite(`languageSwitcher.${locale}`)}
                </option>
              ))}
            </select>
          </div>
        </Group>
        <button type="submit" className={PRIMARY_BUTTON}>
          {isBusy ? t("saving") : t("save")}
        </button>
      </fieldset>
      {isSaved && (
        <p role="status" className="mt-3">
          {t("saved")}
        </p>
      )}
      <AgencyError error={error} invalidText={t("profile.invalid")} />
    </form>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
