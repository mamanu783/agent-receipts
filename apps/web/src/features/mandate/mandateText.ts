import { approvalText } from "../../chain/texts";
import { keccak256, stringToBytes, type Address, type Hex } from "viem";

export const APP = "receipts-v1";
const HEX_ADDRESS = /^0x[0-9a-f]{40}$/;
const HEX_32 = /^0x[0-9a-f]{64}$/;
const UINT = /^(0|[1-9][0-9]{0,77})$/;
export const CATEGORY = /^[a-z0-9-]{1,32}$/;
const UQOR_PER_QOR = 1_000_000n;

/** The mandate the shopper signs, field by field. */
export interface MandateFields {
  registry: string;
  shopper: string;
  agent: string;
  maxAmount: bigint;
  category: string;
  shopsHash: Hex;
  expiry: bigint;
  nonce: bigint;
}

/** What the page downloads for the agent. The signed `text` is the only part that is trusted. */
export interface MandateFile {
  kind: "agent-receipts-mandate";
  version: 1;
  text: string;
  signature: unknown;
  /** The shopper's `qor1` address. */
  shopper: string;
  /** The approved shops (0x, lowercase); their hash is in the signed text. */
  shops: string[];
}

/** keccak256 of the approved shops, lowercase and sorted, joined with commas. */
export function shopsHash(shops: readonly string[]): Hex {
  return keccak256(stringToBytes([...shops].map((s) => s.toLowerCase()).sort().join(",")));
}

/** "1.5" → 1,500,000 uqor. At most six decimals; anything else is refused. */
export function parseQor(text: string): bigint {
  const match = /^(\d{1,12})(?:\.(\d{1,6}))?$/.exec(text.trim());
  if (!match) throw new Error("Enter an amount in QOR, such as 1 or 0.5 (up to six decimals).");
  const uqor = BigInt(match[1]) * UQOR_PER_QOR + BigInt((match[2] ?? "").padEnd(6, "0") || "0");
  if (uqor === 0n) throw new Error("The amount must be more than zero.");
  return uqor;
}

/** The exact text the shopper signs in QoreX. */
export function mandateText(f: { registry: Address; shopper: Address; agent: Address; maxAmount: bigint; category: string; shops: readonly string[]; expiry: bigint; nonce: bigint }): string {
  if (!CATEGORY.test(f.category)) throw new Error("The category can use lowercase letters, numbers and dashes, up to 32 characters.");
  if (f.shops.length === 0) throw new Error("Add at least one approved shop.");
  return approvalText(APP, "mandate", [f.registry, f.shopper, f.agent, f.maxAmount, f.category, shopsHash(f.shops), f.expiry, f.nonce]);
}

/** Reads a mandate text field by field. Anything that is not exactly the mandate format is refused. */
export function parseMandateText(text: string): MandateFields {
  const p = text.split("|");
  const bad = () => new Error("This file isn't a mandate: its text is not in the mandate format.");
  if (p.length !== 11 || p[0] !== APP || p[1] !== "mandate" || p[2] !== "9800") throw bad();
  const [, , , registry, shopper, agent, max, category, hash, expiry, nonce] = p;
  if (![registry, shopper, agent].every((a) => HEX_ADDRESS.test(a)) || !HEX_32.test(hash)) throw bad();
  if (![max, expiry, nonce].every((n) => UINT.test(n)) || !CATEGORY.test(category)) throw bad();
  return { registry, shopper, agent, maxAmount: BigInt(max), category, shopsHash: hash as Hex, expiry: BigInt(expiry), nonce: BigInt(nonce) };
}
