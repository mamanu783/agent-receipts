import { keccak256, stringToBytes, type Address, type Hex } from "viem";
import { parseAddress } from "@qorechain/qoresign";
import { canonicalJson } from "./canonical.js";

export interface CartItem {
  name: string;
  quantity: number;
  /** Price of one unit, in uqor. */
  unitPrice: string;
}

/** What the agent is told to buy. */
export interface CartFile {
  kind: "agent-receipts-cart";
  version: 1;
  /** The shop's 0x address. */
  shop: string;
  /** The payment provider's 0x or qor1 address; the receipt is sealed to it too. */
  provider: string;
  category: string;
  items: CartItem[];
}

export interface Cart {
  shop: Address;
  provider: Address;
  category: string;
  items: CartItem[];
  /** The total price in uqor. */
  total: bigint;
  /** keccak256 of the canonical JSON of the shop, category and items. */
  itemsHash: Hex;
}

const MAX_ITEMS = 50;
const NAME = /^[\x20-\x7e]{1,80}$/;
const UINT = /^(0|[1-9][0-9]{0,30})$/;

/** Checks a cart file and works out its total and hash. Whole numbers only; no item may cost nothing. */
export function readCart(file: unknown): Cart {
  const c = file as Partial<CartFile> | null;
  const bad = (why: string) => new Error(`This cart can't be used: ${why}.`);
  if (!c || typeof c !== "object" || c.kind !== "agent-receipts-cart" || c.version !== 1) throw bad("it is not a cart file");
  if (typeof c.shop !== "string" || typeof c.provider !== "string") throw bad("the shop and the payment provider must be addresses");
  let shop: string;
  let provider: string;
  try {
    shop = parseAddress(c.shop).hex.toLowerCase();
    provider = parseAddress(c.provider).hex.toLowerCase();
  } catch {
    throw bad("the shop and the payment provider must be addresses");
  }
  if (typeof c.category !== "string" || !/^[a-z0-9-]{1,32}$/.test(c.category)) throw bad("the category must be lowercase letters, numbers and dashes");
  if (!Array.isArray(c.items) || c.items.length === 0 || c.items.length > MAX_ITEMS) throw bad(`it needs 1 to ${MAX_ITEMS} items`);
  let total = 0n;
  const items = c.items.map((item): CartItem => {
    const i = item as Partial<CartItem>;
    if (typeof i.name !== "string" || !NAME.test(i.name)) throw bad("an item name must be 1 to 80 plain characters");
    if (!Number.isSafeInteger(i.quantity) || (i.quantity as number) < 1 || (i.quantity as number) > 1_000_000) throw bad("a quantity must be a whole number from 1");
    if (typeof i.unitPrice !== "string" || !UINT.test(i.unitPrice) || BigInt(i.unitPrice) === 0n) throw bad("a price must be a whole number of uqor above zero");
    total += BigInt(i.quantity as number) * BigInt(i.unitPrice);
    return { name: i.name, quantity: i.quantity as number, unitPrice: i.unitPrice };
  });
  const itemsHash = keccak256(stringToBytes(canonicalJson({ shop, category: c.category, items })));
  return { shop: shop as Address, provider: provider as Address, category: c.category, items, total, itemsHash };
}
