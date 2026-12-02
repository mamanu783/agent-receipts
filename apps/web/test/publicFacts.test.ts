import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Address, Hex } from "viem";
import { parsePayment } from "../src/chain/payment";
import { isDemo, roleOf } from "../src/features/receipt/demo";
import { formatKb, isBundleHash, paymentProblem, paymentTime, readPublicFacts, sealedSummary, type PublicFacts } from "../src/features/receipt/publicFacts";
import type { ListClient } from "../src/features/disputes/openReceipt";
import { Unreachable } from "../src/chain/rest";

const tx = JSON.parse(readFileSync(new URL("./fixtures/payment-tx.json", import.meta.url), "utf8"));
const HASH = tx.tx_response.txhash as string;
const payment = parsePayment(tx, HASH);

describe("public receipt facts", () => {
  it("reads the block time of a payment from the REST answer", () => {
    expect(paymentTime(tx)).toBe(BigInt(Date.parse("2026-12-01T17:44:56Z") / 1000));
    expect(paymentTime({})).toBeUndefined();
    expect(paymentTime({ tx_response: { timestamp: "not a time" } })).toBeUndefined();
  });

  it("applies the dispute centre's payment rules, with its sentences", () => {
    const facts = (over: Partial<PublicFacts["order"]> = {}, orderId = payment.memo.replace("receipts:", "")): PublicFacts => ({
      bundleHash: `0x${"11".repeat(32)}`, anchoredAt: 1n, anchoredBlock: 1n, orderId: orderId as Hex, parties: [],
      order: { agent: "0x0000000000000000000000000000000000000001", placedAt: 1n, confirmed: true, shop: "0x0000000000000000000000000000000000000002", amount: BigInt(payment.amount), paymentTx: `0x${HASH}` as Hex, ...over },
    });
    expect(paymentProblem(payment, facts())).toBe("The payment was not sent by the agent that placed the order.");
  });

  it("summarises ciphertext as its size and first bytes, never more", () => {
    const bytes = new Uint8Array(19_915).fill(0xab);
    const s = sealedSummary(bytes);
    expect(s.size).toBe(19_915);
    expect(s.head).toBe("ab".repeat(24));
    expect(formatKb(s.size)).toBe("19.4 KB");
  });

  it("accepts only a 32-byte hex receipt hash", () => {
    expect(isBundleHash(`0x${"2d".repeat(32)}`)).toBe(true);
    expect(isBundleHash("0x2d5a")).toBe(false);
    expect(isBundleHash(`${"2d".repeat(32)}`)).toBe(false);
  });

  it("says a hash with no anchor is not anchored, and a silent node is Unreachable, never empty", async () => {
    const zero: ListClient = { readContract: async () => [0n, 0n, `0x${"0".repeat(64)}`, []], getContractEvents: async () => [] };
    expect(await readPublicFacts(zero, "0x0000000000000000000000000000000000000009" as Address, `0x${"11".repeat(32)}`)).toBeUndefined();
    const down: ListClient = { readContract: async () => { throw new Error("socket"); }, getContractEvents: async () => [] };
    await expect(readPublicFacts(down, "0x0000000000000000000000000000000000000009" as Address, `0x${"11".repeat(32)}`)).rejects.toBeInstanceOf(Unreachable);
  });
});

describe("demo labels", () => {
  it("names the demo accounts' roles and calls anyone else Party N", () => {
    expect(roleOf("0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B", 0)).toBe("Shopper");
    expect(roleOf("0x2887c3644a6b433dbfd86ab74d4e083b9ffb1ce3", 2)).toBe("Payment provider");
    expect(roleOf("0x0000000000000000000000000000000000000001", 3)).toBe("Party 4");
  });

  it("marks a receipt as demo data only when a party is a demo account", () => {
    expect(isDemo(["0x41dB71E7efA4aD43B4328Df7d544106a9eC002EA"])).toBe(true);
    expect(isDemo(["0x0000000000000000000000000000000000000001"])).toBe(false);
  });
});
