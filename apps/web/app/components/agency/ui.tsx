import { type ReactNode, useEffect } from "react";
import { useOutletContext } from "react-router";

import { BUTTON } from "~/components/admin/ui";
import { useAgencyText } from "~/i18n/agency-text";
import type { AgencyContext } from "~/lib/agency-api";
import { ApiError, type RemoteData } from "~/lib/private-api";

const CODES = [
  "EMAIL_TAKEN",
  "SIGNUPS_PAUSED",
  "FILE_INVALID",
  "STORAGE_FULL",
  "AGENCY_NOT_VERIFIED",
  "COUNTRY_NOT_ELIGIBLE",
  "SLOT_TAKEN",
  "PRICE_MISSING",
  "CURRENCY_UNAVAILABLE",
  "TOO_MANY_ORDERS",
  "PAYMENT_NOT_OPEN",
  "RECEIPT_UPLOADED",
  "GATEWAY_FAILED",
  "NOT_FOUND",
] as const;

interface AgencyErrorProps {
  error: unknown;
  /** For requests that the API rejected because of what was typed. */
  invalidText?: string;
}

export function AgencyError({ error, invalidText }: AgencyErrorProps) {
  const { t } = useAgencyText();
  if (!error) return null;

  let text: string = t("errors.generic");
  if (error instanceof ApiError) {
    const code = CODES.find((candidate) => candidate === error.code);
    if (code) text = t(`errors.${code}`);
    else if (error.status === 429) text = t("errors.tooMany");
    else if (error.status === 400 && invalidText) text = invalidText;
  }
  return (
    <p role="alert" className="mt-3 font-bold text-accent">
      {text}
    </p>
  );
}

interface AgencyQueryProps<T> {
  result: RemoteData<T>;
  reload: () => Promise<void>;
  children: (data: T) => ReactNode;
}

/** Loading, error and data states for one request. */
export function AgencyQuery<T>({ result, reload, children }: AgencyQueryProps<T>) {
  const { t } = useAgencyText();
  // Missing in the agency layout itself, which shows the login form.
  const context = useOutletContext<AgencyContext | undefined>();
  const onSessionEnd = context?.reload;
  const sessionEnded =
    result.status === "error" && result.error instanceof ApiError && result.error.status === 401;

  useEffect(() => {
    if (sessionEnded) void onSessionEnd?.();
  }, [sessionEnded, onSessionEnd]);

  if (result.status === "ready") return children(result.data);
  if (result.status === "loading") return <p role="status">{t("loading")}</p>;
  return (
    <>
      <AgencyError error={result.error} />
      <button type="button" onClick={() => void reload()} className={`${BUTTON} mt-4`}>
        {t("retry")}
      </button>
    </>
  );
}

interface TableProps {
  caption: string;
  headings: string[];
  children: ReactNode;
}

/** Scrolls by itself on small screens, so that the page never does. */
export function Table({ caption, headings, children }: TableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm [&_td]:py-3 [&_td]:pe-4 [&_th]:py-3 [&_th]:pe-4 [&_th]:text-start">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-line">
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_th]:font-normal [&_tr]:border-b [&_tr]:border-line/40">
          {children}
        </tbody>
      </table>
    </div>
  );
}
