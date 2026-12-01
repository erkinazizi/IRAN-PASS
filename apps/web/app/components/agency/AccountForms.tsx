import type { AgencyRegisterRequest } from "@iran-pass/shared";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { Link } from "react-router";

import { INPUT, PRIMARY_BUTTON } from "~/components/admin/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { useLocale } from "~/i18n/use-locale";
import { agencyRequest } from "~/lib/agency-api";
import { ApiError } from "~/lib/private-api";
import { forAgenciesPath } from "~/lib/site-paths";

import { AgencyError } from "./ui";

/** Runs a form's request and keeps track of it. */
function useSubmit(submit: () => Promise<void>) {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    setError(null);
    try {
      await submit();
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }
  return { isBusy, error, onSubmit: (event: FormEvent) => void onSubmit(event) };
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "password";
  lang?: "fa" | "en";
  autoComplete?: string;
  minLength?: number;
  maxLength?: number;
}

function Field({ label, value, onChange, type = "text", lang, ...input }: FieldProps) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
        required
        lang={lang}
        // Emails and passwords are always left-to-right.
        dir={lang === "fa" ? "rtl" : "ltr"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT}
        {...input}
      />
    </div>
  );
}

export function LoginForm({ onLogin }: { onLogin: () => Promise<void> }) {
  const { t } = useAgencyText();
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { isBusy, error, onSubmit } = useSubmit(async () => {
    await agencyRequest("POST", "/login", { email, password });
    await onLogin();
  });
  const isWrong = error instanceof ApiError && [400, 401].includes(error.status);

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-sm space-y-4">
      <h1 className="text-2xl font-bold">{t("account.loginTitle")}</h1>
      <Field
        label={t("account.email")}
        type="email"
        autoComplete="username"
        value={email}
        onChange={setEmail}
      />
      <Field
        label={t("account.password")}
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={setPassword}
      />
      <button type="submit" disabled={isBusy} className={PRIMARY_BUTTON}>
        {t("account.login")}
      </button>
      {isWrong ? <Alert>{t("account.wrong")}</Alert> : <AgencyError error={error} />}
      <p>
        <Link to={`${forAgenciesPath(locale)}#register`} className="underline underline-offset-4">
          {t("account.noAccount")}
        </Link>
      </p>
    </form>
  );
}

function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="mt-3 font-bold text-accent">
      {children}
    </p>
  );
}

/** Creates the account and logs in. Emails to the agency are then in the page's language. */
export function RegisterForm({ onRegister }: { onRegister: () => void }) {
  const { t } = useAgencyText();
  const locale = useLocale();
  const [nameFa, setNameFa] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { isBusy, error, onSubmit } = useSubmit(async () => {
    const values: AgencyRegisterRequest = { nameFa, nameEn, email, password, locale };
    await agencyRequest("POST", "/register", values);
    onRegister();
  });

  return (
    <form onSubmit={onSubmit} className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <Field
        label={t("profile.nameFa")}
        lang="fa"
        minLength={2}
        maxLength={100}
        value={nameFa}
        onChange={setNameFa}
      />
      <Field
        label={t("profile.nameEn")}
        lang="en"
        minLength={2}
        maxLength={100}
        value={nameEn}
        onChange={setNameEn}
      />
      <Field
        label={t("account.email")}
        type="email"
        autoComplete="username"
        value={email}
        onChange={setEmail}
      />
      <Field
        label={t("account.newPassword")}
        type="password"
        autoComplete="new-password"
        minLength={12}
        maxLength={200}
        value={password}
        onChange={setPassword}
      />
      <div className="sm:col-span-2">
        <button type="submit" disabled={isBusy} className={PRIMARY_BUTTON}>
          {t("account.register")}
        </button>
        <AgencyError error={error} invalidText={t("account.invalid")} />
      </div>
    </form>
  );
}
