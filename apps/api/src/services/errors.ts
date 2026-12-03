export type AppErrorCode =
  | "NOT_FOUND"
  // Snapshots
  | "NOT_A_DRAFT"
  | "OUTDATED"
  | "NEEDS_REVIEW"
  | "COUNTRIES_REMOVED"
  | "EMPTY"
  // Agencies
  | "EMAIL_TAKEN"
  | "SIGNUPS_PAUSED"
  | "FILE_INVALID"
  | "STORAGE_FULL"
  | "PROFILE_INCOMPLETE"
  | "PROFILE_CHANGED"
  | "INVALID_STATUS"
  // Orders and payments
  | "AGENCY_NOT_VERIFIED"
  | "COUNTRY_NOT_ELIGIBLE"
  | "SLOT_TAKEN"
  | "PRICE_MISSING"
  | "CURRENCY_UNAVAILABLE"
  | "TOO_MANY_ORDERS"
  | "PAYMENT_NOT_OPEN"
  | "RECEIPT_UPLOADED"
  | "GATEWAY_FAILED";

const STATUS_CODES: Partial<Record<AppErrorCode, number>> = {
  NOT_FOUND: 404,
  FILE_INVALID: 400,
  // The site's own limits, not something the person did wrong.
  SIGNUPS_PAUSED: 503,
  STORAGE_FULL: 503,
  GATEWAY_FAILED: 502,
};

/** Something the person can fix. The code tells the website which message to show. */
export class AppError extends Error {
  readonly statusCode: number;

  constructor(readonly code: AppErrorCode) {
    super(code);
    this.statusCode = STATUS_CODES[code] ?? 409;
  }
}
