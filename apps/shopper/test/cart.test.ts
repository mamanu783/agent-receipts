import { describe, expect, it } from "vitest";
import { readCart } from "../src/cart.js";
import { PROVIDER, SHOP } from "./helpers.js";

const cart = (over: Record<string, unknown> = {}) => ({
  kind: "agent-receipts-cart",
  version: 1,
  shop: SHOP,
  provider: PROVIDER,
  category: "groceries",
  items: [
    { name: "Rice 5 kg", quantity: 2, unitPrice: "300000" },
    { name: "Beans 2 kg", quantity: 1, unitPrice: "200000" },
  ],
  ...over,
});

describe("readCart", () => {
  it("totals the items in uqor and hashes the cart", () => {
    const c = readCart(cart());
    expect(c.total).toBe(800_000n);
    expect(c.shop).toBe(SHOP);
    expect(c.itemsHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(readCart(cart()).itemsHash).toBe(c.itemsHash);
  });

  it("changes the hash when an item, the shop or the category changes", () => {
    const base = readCart(cart()).itemsHash;
    expect(readCart(cart({ items: [{ name: "Rice 5 kg", quantity: 3, unitPrice: "300000" }, { name: "Beans 2 kg", quantity: 1, unitPrice: "200000" }] })).itemsHash).not.toBe(base);
    expect(readCart(cart({ shop: "0x00000000000000000000000000000000000000b9" })).itemsHash).not.toBe(base);
    expect(readCart(cart({ category: "snacks" })).itemsHash).not.toBe(base);
  });

  it("refuses what is not a usable cart", () => {
    const refuse = (c: unknown) => expect(() => readCart(c)).toThrow("This cart can't be used");
    refuse(null);
    refuse(cart({ kind: "other" }));
    refuse(cart({ shop: "not an address" }));
    refuse(cart({ category: "Groceries!" }));
    refuse(cart({ items: [] }));
    refuse(cart({ items: [{ name: "x", quantity: 0, unitPrice: "1" }] }));
    refuse(cart({ items: [{ name: "x", quantity: 1.5, unitPrice: "1" }] }));
    refuse(cart({ items: [{ name: "x", quantity: 1, unitPrice: "0" }] }));
    refuse(cart({ items: [{ name: "x", quantity: 1, unitPrice: "1.5" }] }));
    refuse(cart({ items: [{ name: "x\u0000y", quantity: 1, unitPrice: "1" }] }));
    refuse(cart({ items: Array.from({ length: 51 }, () => ({ name: "x", quantity: 1, unitPrice: "1" })) }));
  });
});
