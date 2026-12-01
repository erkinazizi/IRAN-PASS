import { REPORT_REASONS, type ReportReason, type ReportRequest } from "@iran-pass/shared";
import { type FormEvent, useId, useState } from "react";

import { useSponsorsText } from "~/i18n/sponsors-text";
import { reportUrl } from "~/lib/api";

const FIELD = "mt-1 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2";
const TIMEOUT_MS = 20_000;

interface ReportFormProps {
  sponsorshipId: number;
  name: string;
}

/** Lets visitors tell us about an agency, without an account. */
export function ReportForm({ sponsorshipId, name }: ReportFormProps) {
  const { t } = useSponsorsText();
  const id = useId();
  const [state, setState] = useState<"closed" | "open" | "sending" | "failed" | "sent">("closed");
  const [reason, setReason] = useState<ReportReason>("fraud");
  const [details, setDetails] = useState("");

  async function send(event: FormEvent) {
    event.preventDefault();
    setState("sending");
    const report: ReportRequest = { sponsorshipId, reason, details };
    try {
      const response = await fetch(reportUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(report),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      setState(response.ok ? "sent" : "failed");
    } catch {
      setState("failed");
    }
  }

  if (state === "sent") {
    return (
      <p role="status" className="mt-3 text-sm">
        {t("report.sent")}
      </p>
    );
  }
  if (state === "closed") {
    return (
      <button
        type="button"
        onClick={() => setState("open")}
        className="mt-2 min-h-8 cursor-pointer text-xs text-muted underline underline-offset-4"
      >
        {t("report.open")}
        <span className="sr-only">: {name}</span>
      </button>
    );
  }
  return (
    <form onSubmit={(event) => void send(event)} className="mt-3 space-y-3 text-sm">
      <div>
        <label htmlFor={`${id}-reason`}>{t("report.reason")}</label>
        <select
          id={`${id}-reason`}
          value={reason}
          onChange={(event) => setReason(event.target.value as ReportReason)}
          className={FIELD}
        >
          {REPORT_REASONS.map((value) => (
            <option key={value} value={value}>
              {t(`report.reasons.${value}`)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-details`}>{t("report.details")}</label>
        <textarea
          id={`${id}-details`}
          aria-describedby={`${id}-hint`}
          rows={3}
          maxLength={2000}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          className={FIELD}
        />
        <p id={`${id}-hint`} className="text-xs text-muted">
          {t("report.detailsHint")}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={state === "sending"}
          className="min-h-11 cursor-pointer rounded-lg bg-ink px-4 font-bold text-canvas disabled:opacity-50"
        >
          {t("report.send")}
        </button>
        <button
          type="button"
          onClick={() => setState("closed")}
          className="min-h-11 cursor-pointer rounded-lg border border-line px-4"
        >
          {t("report.cancel")}
        </button>
      </div>
      {state === "failed" && (
        <p role="alert" className="font-bold text-accent">
          {t("report.error")}
        </p>
      )}
    </form>
  );
}
