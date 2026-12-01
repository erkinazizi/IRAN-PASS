import type { AdminPayment } from "@iran-pass/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

import { ActionButton } from "~/components/admin/ActionButton";
import { AdminQuery } from "~/components/admin/AdminQuery";
import { INPUT } from "~/components/admin/ui";
import { useAgencyText } from "~/i18n/agency-text";
import { formatDate, formatNumber, formatTime } from "~/i18n/format";
import { useAdminData } from "~/lib/admin-api";
import { API_URL } from "~/lib/api";
import { formatMoney, formatMonths, formatSlot, getPaymentState } from "~/lib/sponsorships";

export default function Payments() {
  const { t } = useTranslation("admin");
  const { result, reload } = useAdminData<AdminPayment[]>("/payments");

  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{t("payments.title")}</h1>
      <AdminQuery result={result} reload={reload}>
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
      </AdminQuery>
    </>
  );
}

interface PaymentCardProps {
  payment: AdminPayment;
  reload: () => Promise<void>;
}

function PaymentCard({ payment, reload }: PaymentCardProps) {
  const { t } = useTranslation("admin");
  const { t: tAgency } = useAgencyText();
  const id = useId();
  const [reference, setReference] = useState("");
  const { agency, currency, status, receiptUrl, sponsorships } = payment;
  const dueAt = new Date(payment.dueAt);
  const name = agency.nameFa;
  const title = t("payments.number", { number: formatNumber("fa", payment.id) });
  const amount = formatMoney(tAgency, "fa", payment.amount, currency);
  const action = { subject: title, onDone: reload };
  const path = `/payments/${payment.id}`;

  return (
    <article className="rounded-xl border border-line/50 bg-surface p-4">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="font-bold">{title}</h2>
        <span>{name}</span>
        <span className="rounded-full border border-line px-3 py-1 text-xs">
          {tAgency(`paymentStatus.${getPaymentState(payment)}`)}
        </span>
        <span className="ms-auto font-bold">{amount}</span>
      </header>
      <ul className="mt-3 space-y-1 text-sm">
        {sponsorships.map((item) => (
          <li key={item.id}>
            {item.countryName}: {formatSlot(tAgency, "fa", item.position)}،{" "}
            {formatMonths(tAgency, "fa", item.months)}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm">
        {receiptUrl ? (
          <a
            href={API_URL + receiptUrl}
            target="_blank"
            rel="noopener"
            className="underline underline-offset-4"
          >
            {t("payments.receipt")}
            <span className="sr-only">: {title}</span>
          </a>
        ) : (
          status === "PENDING" &&
          t("payments.noReceipt", {
            date: formatDate("fa", dueAt),
            time: formatTime("fa", dueAt),
          })
        )}
      </p>
      {payment.reference && (
        <p className="mt-2 text-sm">
          {t("payments.reference")}: <bdi>{payment.reference}</bdi>
        </p>
      )}

      {status === "PENDING" && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="w-full sm:w-72">
            <label htmlFor={id} className="text-sm">
              {t("payments.referenceOptional")}
            </label>
            <input
              id={id}
              dir="ltr"
              maxLength={200}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              className={INPUT}
            />
          </div>
          <ActionButton
            {...action}
            label={t("payments.markPaid")}
            message={t("payments.markPaidConfirm", { amount, name })}
            path={`${path}/mark-paid`}
            body={{ reference }}
          />
          <ActionButton
            {...action}
            label={t("payments.reject")}
            message={t("payments.rejectConfirm")}
            path={`${path}/reject`}
          />
        </div>
      )}
      {status === "PAID" && (
        <div className="mt-4">
          <ActionButton
            {...action}
            label={t("payments.refund")}
            message={t("payments.refundConfirm", { amount })}
            path={`${path}/refund`}
          />
        </div>
      )}
    </article>
  );
}
