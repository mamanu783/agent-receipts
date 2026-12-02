import { verifyMessageWithChain } from "@qorechain/qoresign/network";
import type { MessageSignature } from "@qorechain/qoresign";
import { parseAddress } from "@qorechain/qoresign";
import { keccak256, stringToBytes, type Hex } from "viem";
import { CHAIN_ID, REST } from "./network.js";
import { formatQor, formatUtc } from "./units.js";

/** What the mandate page downloads for the agent. The signed `text` is the only part that is trusted. */
export interface MandateFile {
  kind: "agent-receipts-mandate";
  version: 1;
  text: string;
  signature: MessageSignature;
  /** The shopper's `qor1` address. */
  shopper: string;
  /** The approved shops (0x, lowercase); their hash is in the signed text. */
  shops: string[];
}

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

const HEX_ADDRESS = /^0x[0-9a-f]{40}$/;
const HEX_32 = /^0x[0-9a-f]{64}$/;
const UINT = /^(0|[1-9][0-9]{0,77})$/;
const CATEGORY = /^[a-z0-9-]{1,32}$/;

/** keccak256 of the approved shops, lowercase and sorted, joined with commas. */
export function shopsHash(shops: readonly string[]): Hex {
  return keccak256(stringToBytes([...shops].map((s) => s.toLowerCase()).sort().join(",")));
}

/** Reads the mandate text field by field. Anything that is not exactly the mandate format is refused. */
export function parseMandateText(text: string): MandateFields {
  const p = text.split("|");
  const bad = () => new Error("This file isn't a mandate: its text is not in the mandate format.");
  if (p.length !== 11 || p[0] !== "receipts-v1" || p[1] !== "mandate" || p[2] !== "9800") throw bad();
  const [, , , registry, shopper, agent, max, category, hash, expiry, nonce] = p;
  if (![registry, shopper, agent].every((a) => HEX_ADDRESS.test(a)) || !HEX_32.test(hash)) throw bad();
  if (![max, expiry, nonce].every((n) => UINT.test(n)) || !CATEGORY.test(category)) throw bad();
  return { registry, shopper, agent, maxAmount: BigInt(max), category, shopsHash: hash as Hex, expiry: BigInt(expiry), nonce: BigInt(nonce) };
}

export interface MandateChecks {
  registry: string;
  agent: string;
  /** Chain time in seconds, from the newest block. */
  now: bigint;
  rest?: string;
  fetch?: typeof fetch;
}

/** Everything about the mandate that does not depend on the cart; each refusal is plain English. */
export async function checkMandate(file: MandateFile, checks: MandateChecks): Promise<MandateFields> {
  const fields = parseMandateText(file.text);
  if (parseAddress(file.shopper).hex.toLowerCase() !== fields.shopper) throw new Error("This mandate's shopper doesn't match the one it was signed for.");
  try {
    const { possessionProven } = await verifyMessageWithChain({
      rest: checks.rest ?? REST,
      fetch: checks.fetch,
      chainId: CHAIN_ID,
      signer: file.shopper,
      data: file.text,
      signature: file.signature,
    });
    if (!possessionProven) throw new Error("unproven");
  } catch (error) {
    if (isUnreachable(error)) throw new Error("The testnet isn't answering, so this mandate couldn't be checked. Try again in a moment.");
    throw new Error("This mandate wasn't signed by the shopper's registered key.");
  }
  if (fields.registry !== checks.registry.toLowerCase()) throw new Error("This mandate was made for a different receipts contract.");
  if (fields.agent !== checks.agent.toLowerCase()) throw new Error("This mandate was given to a different agent.");
  if (shopsHash(file.shops) !== fields.shopsHash) throw new Error("The approved shop list doesn't match the one the shopper signed.");
  if (checks.now >= fields.expiry) throw new Error(`This mandate expired on ${formatUtc(fields.expiry)}.`);
  return fields;
}

function isUnreachable(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "NETWORK_UNAVAILABLE";
}

export interface CartRules {
  shop: string;
  category: string;
  total: bigint;
}

export interface MandateBreak {
  rule: "shop" | "category" | "maximum";
  message: string;
}

/** What the mandate says about this cart: the first rule it breaks, or nothing when it is within the mandate. */
export function breakOfMandate(fields: MandateFields, shops: readonly string[], cart: CartRules): MandateBreak | undefined {
  if (!shops.map((s) => s.toLowerCase()).includes(cart.shop.toLowerCase())) {
    return { rule: "shop", message: "This shop isn't on the mandate's approved list." };
  }
  if (cart.category !== fields.category) {
    return { rule: "category", message: `This purchase is in "${cart.category}", but the mandate allows "${fields.category}".` };
  }
  if (cart.total > fields.maxAmount) {
    return { rule: "maximum", message: `The agent exceeded the mandate by ${formatQor(cart.total - fields.maxAmount)} QOR.` };
  }
  return undefined;
}
