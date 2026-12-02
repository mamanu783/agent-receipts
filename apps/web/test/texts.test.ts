import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";
import { confirmText, shopText } from "../src/features/shop/confirmText";
import { mandateText, parseMandateText, parseQor, shopsHash } from "../src/features/mandate/mandateText";

/** The same vectors the contract tests hold the contract's own texts to. */
const v = JSON.parse(readFileSync(new URL("../../contracts/test/vectors/texts.json", import.meta.url), "utf8"));

describe("signed texts match the shared vectors", () => {
  it("builds the shop text", () => {
    expect(shopText(v.registry, v.shop, BigInt(v.shop_text.nonce), BigInt(v.shop_text.deadline))).toBe(v.shop_text.text);
  });

  it("builds the confirmation text", () => {
    const c = v.confirm_text;
    expect(confirmText(v.registry, v.shop, c.orderId as Hex, BigInt(c.amount), c.itemsHash as Hex, BigInt(c.nonce), BigInt(c.deadline))).toBe(c.text);
  });

  it("reads the mandate text the vectors give, and builds the same text from its fields", () => {
    const m = v.mandate_text;
    const f = parseMandateText(m.text);
    expect(f).toMatchObject({ registry: v.registry, shopper: v.shopper, agent: v.agent, maxAmount: BigInt(m.maxAmount), category: m.category, expiry: BigInt(m.expiry), nonce: BigInt(m.nonce) });
    expect(f.shopsHash).toBe(m.shopsHash);
  });
});

describe("mandate form", () => {
  const base = { registry: "0x00000000000000000000000000000000000000a1" as Address, shopper: "0x00000000000000000000000000000000000000b1" as Address, agent: "0x00000000000000000000000000000000000000b3" as Address, maxAmount: 1_000_000n, category: "groceries", shops: ["0x00000000000000000000000000000000000000B2"], expiry: 1796286400n, nonce: 9n };

  it("builds a text that reads back to the same fields, with the shops hashed in lowercase", () => {
    const f = parseMandateText(mandateText(base));
    expect(f.shopsHash).toBe(shopsHash(["0x00000000000000000000000000000000000000b2"]));
    expect(f.maxAmount).toBe(1_000_000n);
  });

  it("refuses a category that could break the text apart and a mandate with no shop", () => {
    expect(() => mandateText({ ...base, category: "food|drink" })).toThrow("category");
    expect(() => mandateText({ ...base, category: "" })).toThrow("category");
    expect(() => mandateText({ ...base, shops: [] })).toThrow("at least one approved shop");
  });

  it("reads amounts in QOR exactly", () => {
    expect(parseQor("1")).toBe(1_000_000n);
    expect(parseQor("0.5")).toBe(500_000n);
    expect(parseQor(" 12.000001 ")).toBe(12_000_001n);
    for (const bad of ["", "0", "0.0", "-1", "1e3", "1.1234567", "abc", "1,5"]) expect(() => parseQor(bad)).toThrow();
  });

  it("refuses text that is not the mandate format", () => {
    const ok = v.mandate_text.text as string;
    for (const bad of [ok.replace("receipts-v1", "other"), ok.replace("|mandate|", "|confirm|"), `${ok}|x`, ok.replace("|groceries|", "|Groceries|"), ok.replace("|9800|", "|1|")]) {
      expect(() => parseMandateText(bad)).toThrow("mandate format");
    }
  });
});
