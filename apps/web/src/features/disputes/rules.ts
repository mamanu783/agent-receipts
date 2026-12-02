import { formatQor, formatUtc } from "../../ui/format";
import type { VerdictInput } from "./verdict";

export type RuleId = "shop" | "category" | "time" | "amount";

export interface RuleResult {
  id: RuleId;
  label: string;
  ok: boolean;
  /** What the mandate allowed, in words. */
  allowed: string;
  /** What the agent did, in words. */
  actual: string;
  /** One short line for the row. */
  summary: string;
}

/**
 * Each of the mandate's four rules on its own, for the rule rows. `verdictFor` stays the only source of the
 * verdict; this uses the same comparisons, so a rule broken here is the rule the verdict names.
 */
export function ruleResults({ fields, shops, cart, placedAt }: VerdictInput): RuleResult[] {
  const shopOk = shops.map((s) => s.toLowerCase()).includes(cart.shop.toLowerCase());
  const categoryOk = cart.category === fields.category;
  const timeOk = placedAt < fields.expiry;
  const amountOk = cart.amount <= fields.maxAmount;
  const n = shops.length;
  return [
    { id: "shop", label: "Shop", ok: shopOk, allowed: `${n} approved shop${n === 1 ? "" : "s"}`, actual: cart.shop, summary: shopOk ? "On the approved list" : "Not on the approved list" },
    { id: "category", label: "Category", ok: categoryOk, allowed: fields.category, actual: cart.category, summary: categoryOk ? `${cart.category} = ${fields.category}` : `"${cart.category}", but the mandate allows "${fields.category}"` },
    { id: "time", label: "Time", ok: timeOk, allowed: `until ${formatUtc(fields.expiry)}`, actual: formatUtc(placedAt), summary: timeOk ? "Placed before the mandate ran out" : `Placed after the mandate expired on ${formatUtc(fields.expiry)}` },
    { id: "amount", label: "Amount", ok: amountOk, allowed: `up to ${formatQor(fields.maxAmount)} QOR`, actual: `${formatQor(cart.amount)} QOR`, summary: amountOk ? `${formatQor(cart.amount)} QOR of ${formatQor(fields.maxAmount)} QOR` : `${formatQor(cart.amount - fields.maxAmount)} QOR over the maximum` },
  ];
}

/** One scale for both bars: where each ends, as a share of the track, with an overrun drawn to at most 3× the limit. */
export function meterScale(allowed: bigint, spent: bigint): { allowedPct: number; spentPct: number; overPct: number; broken: boolean } {
  const cap = allowed * 3n;
  const broken = allowed > 0n && spent > cap;
  const shown = broken ? cap : spent;
  const max = allowed > shown ? allowed : shown;
  if (max === 0n) return { allowedPct: 0, spentPct: 0, overPct: 0, broken: false };
  const pct = (v: bigint) => Number((v * 10_000n) / max) / 100;
  const within = shown > allowed ? allowed : shown;
  return { allowedPct: pct(allowed), spentPct: pct(within), overPct: shown > allowed ? pct(shown - allowed) : 0, broken };
}
