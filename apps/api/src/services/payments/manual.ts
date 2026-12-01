import { asc } from "drizzle-orm";

import { paymentInstructions } from "../../db/schema";
import type { DatabaseOrTransaction } from "../snapshots";
import type { PaymentGateway, PaymentStart } from "./gateway";

export const MANUAL_GATEWAY_ID = "manual";

/**
 * The agency follows the instructions from the admin panel and uploads a receipt. An admin checks
 * that the money has arrived, and then marks the payment as paid.
 */
export class ManualPaymentGateway implements PaymentGateway {
  readonly id = MANUAL_GATEWAY_ID;

  async getCurrencies(db: DatabaseOrTransaction) {
    const rows = await db
      .select({ currency: paymentInstructions.currency })
      .from(paymentInstructions)
      .orderBy(asc(paymentInstructions.currency));
    return rows.map(({ currency }) => currency);
  }

  async start(): Promise<PaymentStart> {
    return { redirectUrl: null, gatewayRef: null };
  }

  /** Only an admin can confirm a manual payment. */
  async verifyCallback() {
    return null;
  }
}
