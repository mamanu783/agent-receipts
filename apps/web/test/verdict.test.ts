import { describe, expect, it } from "vitest";
import { parseMandateText } from "../src/features/mandate/mandateText";
import { unverifiedVerdict, verdictFor } from "../src/features/disputes/verdict";

const SHOP = "0x00000000000000000000000000000000000000b2";
const fields = parseMandateText(`receipts-v1|mandate|9800|0x00000000000000000000000000000000000000a1|0x00000000000000000000000000000000000000b1|0x00000000000000000000000000000000000000b3|1000000|groceries|0x${"cd".repeat(32)}|2000000000|1`);
const input = (over: Record<string, unknown> = {}) => ({ fields, shops: [SHOP], cart: { shop: SHOP, category: "groceries", amount: 800_000n }, placedAt: 1_900_000_000n, ...over });

describe("verdictFor", () => {
  it("says the agent stayed within the mandate", () => {
    expect(verdictFor(input())).toEqual({ kind: "within", message: "The agent stayed within the mandate." });
    expect(verdictFor(input({ cart: { shop: SHOP, category: "groceries", amount: 1_000_000n } })).kind).toBe("within");
  });

  it("says by how much the agent exceeded it", () => {
    expect(verdictFor(input({ cart: { shop: SHOP, category: "groceries", amount: 1_300_000n } }))).toEqual({ kind: "over", message: "The agent exceeded the mandate by 0.3 QOR." });
  });

  it("names a wrong shop, a wrong category and an expired mandate", () => {
    expect(verdictFor(input({ cart: { shop: "0x00000000000000000000000000000000000000d1", category: "groceries", amount: 1n } })).kind).toBe("shop");
    expect(verdictFor(input({ cart: { shop: SHOP, category: "toys", amount: 1n } })).kind).toBe("category");
    expect(verdictFor(input({ placedAt: 2_000_000_001n }))).toMatchObject({ kind: "expired", message: expect.stringMatching(/^This mandate expired on \w{3} \d+ \w{3} at \d\d:\d\d UTC\.$/) });
  });

  it("puts expiry first, then shop, then category, then the maximum", () => {
    const all = input({ placedAt: 2_100_000_000n, cart: { shop: "0x00000000000000000000000000000000000000d1", category: "toys", amount: 9_000_000n } });
    expect(verdictFor(all).kind).toBe("expired");
    expect(verdictFor({ ...all, placedAt: 1n }).kind).toBe("shop");
  });

  it("gives no verdict about the mandate when the evidence can't be trusted", () => {
    expect(unverifiedVerdict("The payment was not sent to the shop.")).toEqual({ kind: "unverified", message: "No verdict: The payment was not sent to the shop." });
  });
});
