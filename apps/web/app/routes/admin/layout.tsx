import type { AdminUser } from "@iran-pass/shared";
import { type FormEvent, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet } from "react-router";

import { BUTTON, ErrorText, INPUT, PRIMARY_BUTTON } from "~/components/admin/ui";
import { ThemeToggle } from "~/components/ui/theme-toggle";
import { getI18n } from "~/i18n/i18n";
import { adminRequest, useAdminData } from "~/lib/admin-api";
import { ApiError } from "~/lib/private-api";
import admin from "~/locales/admin.fa.json";

// The admin pages are only in Persian (PLAN.md section 7.3), and only they load this text. It
// never changes, so adding it to the shared Persian instance is safe.
const i18n = getI18n("fa");
i18n.addResourceBundle("fa", "admin", admin);

export function meta() {
  return [{ title: i18n.t("admin:title") }, { name: "robots", content: "noindex, nofollow" }];
}

const PAGES = [
  ["snapshots", "snapshots"],
  ["agencies", "agencies"],
  ["payments", "payments"],
  ["sponsorships", "sponsorships"],
  ["reports", "reports"],
  ["settings", "sponsor-settings"],
] as const;

/** Everything inside loads in the browser and needs a session, so the HTML has no private data. */
export default function AdminLayout() {
  const { t } = useTranslation("admin");
  const { result, reload } = useAdminData<AdminUser>("/me");
  const loggedOut =
    result.status === "error" && result.error instanceof ApiError && result.error.status === 401;

  async function logOut() {
    try {
      await adminRequest("POST", "/logout");
    } finally {
      await reload();
    }
  }

  return (
    <div className="mx-auto min-h-dvh max-w-6xl px-4 sm:px-6">
      <header className="flex flex-wrap items-center gap-3 py-4">
        <Link to="/admin/snapshots" className="me-auto font-bold">
          {t("title")}
        </Link>
        <ThemeToggle />
        {result.status === "ready" && (
          <>
            <bdi className="text-sm text-muted">{result.data.email}</bdi>
            <button type="button" onClick={() => void logOut()} className={BUTTON}>
              {t("logout")}
            </button>
          </>
        )}
      </header>
      {result.status === "ready" && (
        <nav
          aria-label={t("nav.label")}
          className="flex gap-1 overflow-x-auto border-b border-line/40"
        >
          {PAGES.map(([name, path]) => (
            <NavLink
              key={name}
              to={`/admin/${path}`}
              className="flex min-h-11 items-center border-b-2 border-transparent px-3 text-sm whitespace-nowrap aria-[current]:border-accent aria-[current]:font-bold"
            >
              {t(`nav.${name}`)}
            </NavLink>
          ))}
        </nav>
      )}
      <main className="py-6">
        {result.status === "loading" && <p role="status">{t("loading")}</p>}
        {loggedOut && <LoginForm onLogin={reload} />}
        {result.status === "error" && !loggedOut && (
          <>
            <ErrorText error={result.error} />
            <button type="button" onClick={() => void reload()} className={`${BUTTON} mt-4`}>
              {t("retry")}
            </button>
          </>
        )}
        {result.status === "ready" && <Outlet context={{ onSessionEnd: reload }} />}
      </main>
    </div>
  );
}

function LoginForm({ onLogin }: { onLogin: () => Promise<void> }) {
  const { t } = useTranslation("admin");
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const status = error instanceof ApiError ? error.status : null;

  async function logIn(event: FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    setError(null);
    try {
      await adminRequest("POST", "/login", { email, password });
      await onLogin();
    } catch (problem) {
      setError(problem);
      setIsBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void logIn(event)} className="mx-auto max-w-sm">
      <h1 className="mb-6 text-2xl font-bold">{t("login.title")}</h1>
      <label htmlFor={`${id}-email`}>{t("login.email")}</label>
      <input
        id={`${id}-email`}
        type="email"
        dir="ltr"
        required
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        className={`${INPUT} mb-4`}
      />
      <label htmlFor={`${id}-password`}>{t("login.password")}</label>
      <input
        id={`${id}-password`}
        type="password"
        dir="ltr"
        required
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className={`${INPUT} mb-6`}
      />
      <button type="submit" disabled={isBusy} className={PRIMARY_BUTTON}>
        {t("login.submit")}
      </button>
      {status === 400 || status === 401 || status === 429 ? (
        <p role="alert" className="mt-3 font-bold text-accent">
          {status === 429 ? t("login.tooMany") : t("login.wrong")}
        </p>
      ) : (
        <ErrorText error={error} />
      )}
    </form>
  );
}
