import { describe, expect, it } from "vitest";
import { parseMandateText } from "../src/features/mandate/mandateText";
import { meterScale, ruleResults } from "../src/features/disputes/rules";
import { verdictFor } from "../src/features/disputes/verdict";

const SHOP = "0x00000000000000000000000000000000000000b2";
const OTHER = "0x00000000000000000000000000000000000000d1";
const fields = parseMandateText(`receipts-v1|mandate|9800|0x00000000000000000000000000000000000000a1|0x00000000000000000000000000000000000000b1|0x00000000000000000000000000000000000000b3|1000000|groceries|0x${"cd".repeat(32)}|2000000000|1`);
const input = (over: Record<string, unknown> = {}) => ({ fields, shops: [SHOP], cart: { shop: SHOP, category: "groceries", amount: 800_000n }, placedAt: 1_900_000_000n, ...over });
const KIND_OF = { time: "expired", shop: "shop", category: "category", amount: "over" } as const;
const PRECEDENCE = ["time", "shop", "category", "amount"] as const;

const VECTORS = [
  input(),
  input({ cart: { shop: SHOP, category: "groceries", amount: 1_000_000n } }),
  input({ cart: { shop: SHOP, category: "groceries", amount: 1_300_000n } }),
  input({ cart: { shop: OTHER, category: "groceries", amount: 1n } }),
  input({ cart: { shop: SHOP, category: "toys", amount: 1n } }),
  input({ placedAt: 2_000_000_001n }),
  input({ placedAt: 2_000_000_000n }),
  input({ placedAt: 2_100_000_000n, cart: { shop: OTHER, category: "toys", amount: 9_000_000n } }),
  input({ placedAt: 1n, cart: { shop: OTHER, category: "toys", amount: 9_000_000n } }),
];

describe("ruleResults", () => {
  it("returns the four rules, in the order the rows show them", () => {
    expect(ruleResults(input()).map((r) => r.id)).toEqual(["shop", "category", "time", "amount"]);
    expect(ruleResults(input()).every((r) => r.ok)).toBe(true);
  });

  it("agrees with verdictFor on every vector: the first broken rule in its precedence is the verdict's kind", () => {
    for (const v of VECTORS) {
      const rules = Object.fromEntries(ruleResults(v).map((r) => [r.id, r]));
      const first = PRECEDENCE.find((id) => !rules[id].ok);
      expect(verdictFor(v).kind).toBe(first ? KIND_OF[first] : "within");
    }
  });

  it("states each rule in QOR and words", () => {
    const over = Object.fromEntries(ruleResults(input({ cart: { shop: SHOP, category: "groceries", amount: 1_300_000n } })).map((r) => [r.id, r]));
    expect(over.amount).toMatchObject({ ok: false, allowed: "up to 1 QOR", actual: "1.3 QOR", summary: "0.3 QOR over the maximum" });
    expect(over.shop.allowed).toBe("1 approved shop");
    expect(over.time.allowed).toMatch(/^until \w{3} \d+ \w{3} at \d\d:\d\d UTC$/);
  });
});

describe("meterScale", () => {
  it("puts both bars on one scale, with the overrun after the limit", () => {
    expect(meterScale(1_000_000n, 800_000n)).toEqual({ allowedPct: 100, spentPct: 80, overPct: 0, broken: false });
    const over = meterScale(1_000_000n, 1_300_000n);
    expect(over.allowedPct).toBeCloseTo(76.92, 1);
    expect(over.spentPct).toBeCloseTo(76.92, 1);
    expect(over.allowedPct + over.overPct).toBeCloseTo(100, 1);
  });

  it("draws a huge overrun to three times the limit and says the scale is broken", () => {
    const s = meterScale(1_000_000n, 50_000_000n);
    expect(s.broken).toBe(true);
    expect(s.allowedPct).toBeCloseTo(33.33, 1);
  });

  it("handles zero without dividing by it", () => {
    expect(meterScale(0n, 0n)).toEqual({ allowedPct: 0, spentPct: 0, overPct: 0, broken: false });
  });
});
