import { type ReactNode, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "~/lib/private-api";

export const BUTTON =
  "min-h-11 cursor-pointer rounded-lg border border-line px-4 text-sm hover:bg-raised disabled:cursor-not-allowed disabled:opacity-50";
export const PRIMARY_BUTTON =
  "min-h-11 cursor-pointer rounded-lg bg-ink px-4 text-sm font-bold text-canvas disabled:cursor-not-allowed disabled:opacity-50";
export const INPUT = "min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2";

const CODES = [
  "NOT_A_DRAFT",
  "OUTDATED",
  "NEEDS_REVIEW",
  "COUNTRIES_REMOVED",
  "EMPTY",
  "NOT_FOUND",
  "PROFILE_INCOMPLETE",
  "PROFILE_CHANGED",
  "INVALID_STATUS",
  "PAYMENT_NOT_OPEN",
  "AGENCY_NOT_VERIFIED",
  "COUNTRY_NOT_ELIGIBLE",
] as const;

export function ErrorText({ error }: { error: unknown }) {
  const { t } = useTranslation("admin");
  if (!error) return null;
  const code = error instanceof ApiError && CODES.find((candidate) => candidate === error.code);
  return (
    <p role="alert" className="mt-3 font-bold text-accent">
      {code ? t(`errors.${code}`) : t("error")}
    </p>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border-s-4 border-accent bg-surface p-4">{children}</p>;
}

interface ConfirmDialogProps {
  message: string;
  confirmLabel: string;
  isBusy: boolean;
  error: unknown;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A modal dialog. The browser keeps focus inside it, and Escape cancels. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { message, confirmLabel, isBusy, error, onConfirm, onCancel } = props;
  const { t } = useTranslation("admin");
  const ref = useRef<HTMLDialogElement>(null);
  const messageId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={messageId}
      onCancel={(event) => {
        event.preventDefault();
        if (!isBusy) onCancel();
      }}
      className="m-auto max-w-md rounded-xl border border-line bg-surface p-6 text-ink backdrop:bg-black/60"
    >
      <p id={messageId}>{message}</p>
      <ErrorText error={error} />
      <div className="mt-6 flex flex-wrap gap-3">
        {/* First, so it has focus: pressing Enter by accident must not confirm. */}
        <button type="button" disabled={isBusy} onClick={onCancel} className={BUTTON}>
          {t("cancel")}
        </button>
        <button type="button" disabled={isBusy} onClick={onConfirm} className={PRIMARY_BUTTON}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
