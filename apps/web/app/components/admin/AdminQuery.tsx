import { type ReactNode, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useOutletContext } from "react-router";

import { AdminApiError, type AdminData } from "~/lib/admin-api";

import { BUTTON, ErrorText } from "./ui";

export interface AdminContext {
  /** Shows the login form again if the session has ended. */
  onSessionEnd: () => Promise<void>;
}

interface AdminQueryProps<T> {
  result: AdminData<T>;
  reload: () => Promise<void>;
  children: (data: T) => ReactNode;
}

/** Loading, error and data states for one admin request. */
export function AdminQuery<T>({ result, reload, children }: AdminQueryProps<T>) {
  const { t } = useTranslation("admin");
  const { onSessionEnd } = useOutletContext<AdminContext>();
  const sessionEnded =
    result.status === "error" &&
    result.error instanceof AdminApiError &&
    result.error.status === 401;

  useEffect(() => {
    if (sessionEnded) void onSessionEnd();
  }, [sessionEnded, onSessionEnd]);

  if (result.status === "ready") return children(result.data);
  if (result.status === "loading" || sessionEnded) return <p role="status">{t("loading")}</p>;
  return (
    <>
      <ErrorText error={result.error} />
      <button type="button" onClick={() => void reload()} className={`${BUTTON} mt-4`}>
        {t("retry")}
      </button>
    </>
  );
}
