import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { approvalText } from "../src/chain/texts";

/** The same vectors the contract tests hold the contract's own texts to. */
const v = JSON.parse(readFileSync(new URL("../../contracts/test/vectors/texts.json", import.meta.url), "utf8"));

describe("approvalText", () => {
  it("builds the confirmation text of the shared vectors", () => {
    const c = v.confirm_text;
    expect(approvalText("receipts-v1", "confirm", [v.registry, v.shop, c.orderId, BigInt(c.amount), c.itemsHash, BigInt(c.nonce), BigInt(c.deadline)])).toBe(c.text);
  });

  it("builds the mandate text of the shared vectors", () => {
    const m = v.mandate_text;
    expect(approvalText("receipts-v1", "mandate", [v.registry, v.shopper, v.agent, BigInt(m.maxAmount), m.category, m.shopsHash, BigInt(m.expiry), BigInt(m.nonce)])).toBe(m.text);
  });

  it("writes addresses and 32-byte values in lowercase and numbers in decimal", () => {
    expect(approvalText("a-v1", "x", ["0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B", `0x${"AB".repeat(32)}`, 10n, "plain Text"])).toBe(`a-v1|x|9800|0x2c4bb95e77abf9672bb94e406cdccade68f8e35b|0x${"ab".repeat(32)}|10|plain Text`);
  });

  it("refuses a field with a separator, a negative number, a reserved start and a text over 4,096 bytes", () => {
    expect(() => approvalText("a-v1", "x", ["a|b"])).toThrow("separator");
    expect(() => approvalText("a-v1", "x", [-1n])).toThrow("negative");
    expect(() => approvalText("qorechain-x", "x", [])).toThrow("another QoreChain signing domain");
    expect(() => approvalText("a-v1", "x", ["y".repeat(4100)])).toThrow("4,096");
    expect(approvalText("a-v1", "x", ["y".repeat(4000)]).length).toBeLessThanOrEqual(4096);
  });
});
