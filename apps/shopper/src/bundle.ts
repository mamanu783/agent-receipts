import type { MessageSignature } from "@qorechain/qoresign";
import type { Cart } from "./cart.js";
import type { Confirmation } from "./confirmation.js";
import type { Payment } from "./payment.js";

/** One line of what the agent did, in order. */
export interface ActionLine {
  /** The step, such as `mandate-checked` or `payment-sent`. */
  step: string;
  /** A short fact about the step, never a secret. */
  detail: string;
}

export interface Bundle {
  kind: "agent-receipt";
  version: 1;
  mandate: { text: string; signature: MessageSignature; shopper: string; shops: string[] };
  cart: { shop: string; category: string; items: Cart["items"] };
  actions: ActionLine[];
  confirmation: Confirmation;
  payment: Payment;
  /** The order this receipt is for. */
  orderId: string;
}

/** Puts the evidence of one purchase into the receipt every party receives. */
export function buildBundle(parts: Omit<Bundle, "kind" | "version">): Bundle {
  return { kind: "agent-receipt", version: 1, ...parts };
}
