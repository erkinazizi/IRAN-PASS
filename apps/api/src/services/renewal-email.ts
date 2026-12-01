import type { Locale } from "@iran-pass/shared";

import type { Mail } from "./mailer";

const formatDate: Record<Locale, (date: Date) => string> = {
  fa: (date) =>
    new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      timeZone: "Asia/Tehran",
      dateStyle: "long",
    }).format(date),
  en: (date) =>
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tehran", dateStyle: "medium" }).format(date),
};

interface RenewalEmailOptions {
  to: string;
  locale: Locale;
  countryName: string;
  endsAt: Date;
  webOrigin: string;
}

/** In the agency's own language. */
export function buildRenewalEmail(options: RenewalEmailOptions): Mail {
  const { to, locale, countryName, webOrigin } = options;
  const date = formatDate[locale](options.endsAt);
  const url = `${webOrigin}/${locale}/agency/buy`;
  if (locale === "fa") {
    return {
      to,
      subject: `جایگاه حامی شما برای ${countryName} به‌زودی تمام می‌شود`,
      text: `سلام،\n\nجایگاه حامی شما در IRAN-PASS برای ${countryName} در ${date} تمام می‌شود.\nاگر می‌خواهید این جایگاه را نگه دارید، پیش از این تاریخ آن را تمدید کنید:\n${url}\n\nIRAN-PASS`,
    };
  }
  return {
    to,
    subject: `Your sponsored slot for ${countryName} ends soon`,
    text: `Hello,\n\nYour sponsored slot on IRAN-PASS for ${countryName} ends on ${date}.\nTo keep it, renew it before then:\n${url}\n\nIRAN-PASS`,
  };
}
