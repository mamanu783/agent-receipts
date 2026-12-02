import { formatQor, formatUtc } from "../../ui/format";
import type { MandateFields } from "../mandate/mandateText";

export type VerdictKind = "within" | "over" | "shop" | "category" | "expired" | "unverified";

export interface Verdict {
  kind: VerdictKind;
  /** The sentence the person reads. */
  message: string;
}

export interface VerdictInput {
  fields: MandateFields;
  /** The approved shops, lowercase. */
  shops: readonly string[];
  /** The shop and category of the cart, and the amount the order records, in uqor. */
  cart: { shop: string; category: string; amount: bigint };
  /** When the registry recorded the order, in Unix seconds. */
  placedAt: bigint;
}

/**
 * What the mandate says about the purchase: the first rule it broke, or that it stayed within the mandate.
 * This is a hint drawn from signed evidence, not a ruling; it is only given when every check passed.
 */
export function verdictFor({ fields, shops, cart, placedAt }: VerdictInput): Verdict {
  if (placedAt >= fields.expiry) return { kind: "expired", message: `This mandate expired on ${formatUtc(fields.expiry)}.` };
  if (!shops.map((s) => s.toLowerCase()).includes(cart.shop.toLowerCase())) return { kind: "shop", message: "The agent bought from a shop that isn't on the mandate's approved list." };
  if (cart.category !== fields.category) return { kind: "category", message: `The agent bought "${cart.category}", but the mandate allows "${fields.category}".` };
  if (cart.amount > fields.maxAmount) return { kind: "over", message: `The agent exceeded the mandate by ${formatQor(cart.amount - fields.maxAmount)} QOR.` };
  return { kind: "within", message: "The agent stayed within the mandate." };
}

/** What is shown when a check failed or could not be made: no verdict about the mandate is given. */
export function unverifiedVerdict(reason: string): Verdict {
  return { kind: "unverified", message: `No verdict: ${reason}` };
}
