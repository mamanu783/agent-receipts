import { describe, expect, it } from "vitest";
import { MAX_BUNDLE_BYTES, parseBundle } from "../src/features/disputes/bundle";

const good = () => ({
  kind: "agent-receipt", version: 1, orderId: `0x${"ab".repeat(32)}`,
  mandate: { text: "t", signature: { signatureType: "x" }, shopper: "qor1x", shops: ["0xaa"] },
  cart: { shop: "0xaa", category: "groceries", items: [{ name: "Rice", quantity: 2, unitPrice: "300000" }] },
  actions: [{ step: "payment-sent", detail: "ok" }],
  confirmation: { text: "c", signature: "AAAA", txHash: "0x1" },
  payment: { txHash: "0x1", from: "a", to: "b", amount: "1", memo: "m" },
});
const bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));

describe("parseBundle", () => {
  it("reads a well-formed receipt", () => {
    expect(parseBundle(bytes(good())).cart.items[0].name).toBe("Rice");
  });

  it("refuses anything else in the same plain words", () => {
    const refuse = (b: Uint8Array) => expect(() => parseBundle(b)).toThrow("This isn't an Agent Receipts receipt.");
    refuse(new TextEncoder().encode("not json"));
    refuse(new Uint8Array([0xff, 0xfe, 0xfd]));
    refuse(bytes([]));
    refuse(bytes({ ...good(), kind: "other" }));
    refuse(bytes({ ...good(), version: 2 }));
    refuse(bytes({ ...good(), orderId: "0xAB" }));
    refuse(bytes({ ...good(), cart: { ...good().cart, items: [{ name: "x", quantity: 1.5, unitPrice: "1" }] } }));
    refuse(bytes({ ...good(), cart: { ...good().cart, items: [{ name: "x", quantity: 1, unitPrice: "-1" }] } }));
    refuse(bytes({ ...good(), actions: Array.from({ length: 101 }, () => ({ step: "a", detail: "b" })) }));
    refuse(bytes({ ...good(), payment: { txHash: 1 } }));
    refuse(bytes({ ...good(), mandate: { ...good().mandate, shops: [1] } }));
  });

  it("refuses a well-formed receipt that is over the size limit", () => {
    const big = { ...good(), actions: [{ step: "x", detail: "y".repeat(MAX_BUNDLE_BYTES) }] };
    expect(() => parseBundle(bytes(big))).toThrow("This isn't an Agent Receipts receipt.");
    expect(parseBundle(bytes({ ...good(), actions: [{ step: "x", detail: "y".repeat(1000) }] })).actions).toHaveLength(1);
  });

  it("refuses a receipt over the size limit before reading it", () => {
    expect(() => parseBundle(new Uint8Array(MAX_BUNDLE_BYTES + 1))).toThrow("This isn't an Agent Receipts receipt.");
  });
});
