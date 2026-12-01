import type { Currency } from "@iran-pass/shared";

import type { DatabaseOrTransaction } from "../snapshots";
import { ManualPaymentGateway } from "./manual";

export interface PaymentRequest {
  id: number;
  amount: bigint;
  currency: Currency;
}

export interface PaymentStart {
  /** Where the agency pays. Null if it pays by hand and then uploads a receipt. */
  redirectUrl: string | null;
  /** The gateway's own id for this payment. */
  gatewayRef: string | null;
}

/** What the gateway itself says happened. Never trust the callback's own values. */
export interface PaymentResult {
  paymentId: number;
  isPaid: boolean;
  amount: bigint;
  currency: Currency;
  gatewayRef: string;
  /** Saved for later checks. Must not contain card numbers or other secrets. */
  raw: unknown;
}

export interface PaymentCallback {
  body: unknown;
  query: unknown;
  headers: Record<string, string | string[] | undefined>;
}

/** One way to pay. To add or change one, only this interface has to be implemented. */
export interface PaymentGateway {
  /** Saved with each payment, so it must never change. */
  readonly id: string;
  /** The currencies that can be paid in right now. */
  getCurrencies(db: DatabaseOrTransaction): Promise<Currency[]>;
  /** Called after the order is saved, and never inside a transaction. */
  start(payment: PaymentRequest): Promise<PaymentStart>;
  /**
   * Confirms a callback with the gateway's server. Null if it is not real, or if this gateway has
   * no callbacks.
   */
  verifyCallback(callback: PaymentCallback): Promise<PaymentResult | null>;
}

/** The first gateway that takes a currency is used for it. */
export const DEFAULT_GATEWAYS: readonly PaymentGateway[] = [new ManualPaymentGateway()];
