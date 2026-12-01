import { type AgencyPayment, DOCUMENT_TYPES, MAX_DOCUMENT_BYTES } from "@iran-pass/shared";
import { useState } from "react";

import { BUTTON } from "~/components/admin/ui";
import { FileUpload } from "~/components/agency/FileUpload";
import { AgencyError, AgencyQuery } from "~/components/agency/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { formatDate, formatNumber, formatTime } from "~/i18n/format";
import { useLocale } from "~/i18n/use-locale";
import { agencyRequest, useAgencyData } from "~/lib/agency-api";
import { API_URL } from "~/lib/api";
import { formatMoney, formatMonths, formatSlot, getPaymentState } from "~/lib/sponsorships";

export default function Payments() {
  const { t } = useAgencyText();
  const locale = useLocale();
  const { result, reload } = useAgencyData<AgencyPayment[]>(`/payments?lang=${locale}`);

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("payments.title")}</h1>
      <AgencyQuery result={result} reload={reload}>
        {(payments) =>
          payments.length === 0 ? (
            <p>{t("payments.empty")}</p>
          ) : (
            <div className="space-y-4">
              {payments.map((payment) => (
                <PaymentCard key={payment.id} payment={payment} reload={reload} />
              ))}
            </div>
          )
        }
      </AgencyQuery>
    </>
  );
}

interface PaymentProps {
  payment: AgencyPayment;
  reload: () => Promise<void>;
}

function PaymentCard({ payment, reload }: PaymentProps) {
  const { t } = useAgencyText();
  const locale = useLocale();
  const { id, amount, currency, createdAt, paidAt, receiptUrl, sponsorships } = payment;
  const state = getPaymentState(payment);
  const date = (value: string) => formatDate(locale, new Date(value));

  return (
    <article className="rounded-2xl border border-line/60 bg-surface p-5">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-bold">
          {t("payments.number", { number: formatNumber(locale, id) })}
        </h2>
        <span className="rounded-full border border-line px-3 py-1 text-xs">
          {t(`paymentStatus.${state}`)}
        </span>
        <span className="ms-auto font-bold">{formatMoney(t, locale, amount, currency)}</span>
      </header>
      <p className="mt-2 text-sm text-muted">
        {t("payments.created", { date: date(createdAt) })}
        {paidAt && <> / {t("payments.paidAt", { date: date(paidAt) })}</>}
      </p>
      <ul className="mt-4 space-y-1 text-sm">
        {sponsorships.map((item) => (
          <li key={item.id} className="flex flex-wrap justify-between gap-x-4">
            <span>
              {item.countryName}: {formatSlot(t, locale, item.position)},{" "}
              {formatMonths(t, locale, item.months)}
            </span>
            <span>{formatMoney(t, locale, item.amount, item.currency)}</span>
          </li>
        ))}
      </ul>
      {payment.status === "PENDING" ? (
        <OpenPayment payment={payment} reload={reload} />
      ) : (
        receiptUrl && (
          <p className="mt-4 text-sm">
            <a
              href={API_URL + receiptUrl}
              target="_blank"
              rel="noopener"
              className="underline underline-offset-4"
            >
              {t("payments.receipt")}
            </a>
          </p>
        )
      )}
    </article>
  );
}

function OpenPayment({ payment, reload }: PaymentProps) {
  const { t } = useAgencyText();
  const locale = useLocale();
  const { id, gateway, instructions, receiptUrl } = payment;
  const dueAt = new Date(payment.dueAt);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function cancel() {
    if (!window.confirm(t("payments.cancelConfirm"))) return;
    setIsBusy(true);
    setError(null);
    try {
      await agencyRequest("POST", `/payments/${id}/cancel`);
      await reload();
    } catch (problem) {
      setError(problem);
    }
    setIsBusy(false);
  }

  return (
    <div className="mt-4 space-y-4 border-t border-line/40 pt-4">
      {receiptUrl ? (
        <p>{t("payments.review")}</p>
      ) : (
        <p className="font-bold">
          {t("payments.due", {
            date: formatDate(locale, dueAt),
            time: formatTime(locale, dueAt),
          })}
        </p>
      )}
      {gateway === "manual" && (
        <>
          <div>
            <h3 className="font-bold">{t("payments.howToPay")}</h3>
            <p className="whitespace-pre-line">{instructions ?? t("payments.noInstructions")}</p>
          </div>
          <FileUpload
            label={t("files.receipt")}
            path={`/payments/${id}/receipt`}
            types={DOCUMENT_TYPES}
            maxBytes={MAX_DOCUMENT_BYTES}
            currentUrl={receiptUrl}
            onUploaded={reload}
          />
        </>
      )}
      {!receiptUrl && (
        <button type="button" disabled={isBusy} onClick={() => void cancel()} className={BUTTON}>
          {t("payments.cancel")}
        </button>
      )}
      <AgencyError error={error} />
    </div>
  );
}
