import { fromBase64, messagePqSignBytes, parseAddress, pqVerify } from "@qorechain/qoresign";
import { fetchPqKeyStatus, verifyMessageWithChain } from "@qorechain/qoresign/network";
import { keccak256, stringToBytes, type Address, type Hex } from "viem";
import { canonicalJson } from "../../chain/canonical";
import { REGISTRY_ABI } from "../../chain/generated/contracts";
import { readPayment } from "../../chain/payment";
import { CHAIN_ID, REST, Unreachable } from "../../chain/rest";
import { formatUtc } from "../../ui/format";
import { parseMandateText, shopsHash } from "../mandate/mandateText";
import type { BundleEvidence } from "./bundle";
import { unverifiedVerdict, verdictFor, type Verdict } from "./verdict";

export interface Check {
  id: string;
  title: string;
  /** `unknown` means the check could not be made; it never counts as a pass. */
  status: "pass" | "fail" | "warn" | "unknown";
  detail: string;
}

export interface Report {
  checks: Check[];
  verdict: Verdict;
}

const qorAddress = (hex: string) => parseAddress(hex).bech32;

/** The part of a viem public client these checks use. */
export interface ReadClient {
  readContract(args: { address: Address; abi: typeof REGISTRY_ABI; functionName: string; args?: readonly unknown[] }): Promise<unknown>;
}

export interface CheckContext {
  registry: Address;
  client: ReadClient;
  rest?: string;
  fetchImpl?: typeof fetch;
}

type OrderTuple = readonly [Address, bigint, boolean, Address, Hex, bigint, Hex];

const pass = (id: string, title: string, detail: string): Check => ({ id, title, status: "pass", detail });
const fail = (id: string, title: string, detail: string): Check => ({ id, title, status: "fail", detail });

/** Runs one check; a node that does not answer is "could not check", and any other surprise is a failure. */
async function guard(id: string, title: string, run: () => Promise<Check>): Promise<Check> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Unreachable || (error as { name?: string }).name === "Unreachable") return { id, title, status: "unknown", detail: "The testnet isn't answering, so this couldn't be checked. Try again in a moment." };
    return fail(id, title, error instanceof Error ? error.message : "This check could not be completed.");
  }
}

const read = <T>(ctx: CheckContext, functionName: string, args: readonly unknown[]) =>
  ctx.client.readContract({ address: ctx.registry, abi: REGISTRY_ABI, functionName, args }).catch(() => {
    throw new Unreachable();
  }) as Promise<T>;

/**
 * Checks an opened receipt against the chain: the anchor, the order, the mandate's signature, the shop's
 * confirmation, the payment and the cart. Every fact is read again from the chain, never taken from the receipt.
 */
export async function checkBundle(bundle: BundleEvidence, bundleHash: Hex, ctx: CheckContext): Promise<Report> {
  const checks: Check[] = [];
  const orderId = bundle.orderId as Hex;
  let order: OrderTuple | undefined;
  let placedAt = 0n;

  checks.push(await guard("anchor", "Anchored on chain", async () => {
    const status = (await read<readonly [bigint, bigint, Hex, readonly Address[]]>(ctx, "status", [bundleHash]));
    if (status[0] === 0n || status[2] !== orderId) return fail("anchor", "Anchored on chain", "This receipt doesn't match what was anchored on chain.");
    return pass("anchor", "Anchored on chain", `Anchored ${formatUtc(status[0])} in block ${status[1]}, for ${status[3].length} parties.`);
  }));

  checks.push(await guard("order", "Order and confirmation recorded", async () => {
    order = await read<OrderTuple>(ctx, "orders", [orderId]);
    if (order[0] === "0x0000000000000000000000000000000000000000") return fail("order", "Order and confirmation recorded", "The chain has no such order.");
    placedAt = order[1];
    if (!order[2]) return fail("order", "Order and confirmation recorded", "The shop never confirmed this order on chain.");
    return pass("order", "Order and confirmation recorded", `Placed ${formatUtc(order[1])} and confirmed by the shop on chain.`);
  }));

  checks.push(await guard("mandate", "Mandate signed by the shopper", async () => {
    const fields = parseMandateText(bundle.mandate.text);
    try {
      const { possessionProven } = await verifyMessageWithChain({ rest: ctx.rest ?? REST, fetch: ctx.fetchImpl, chainId: CHAIN_ID, signer: bundle.mandate.shopper, data: bundle.mandate.text, signature: bundle.mandate.signature as never });
      if (!possessionProven) throw new Error("unproven");
    } catch (error) {
      if ((error as { code?: string }).code === "NETWORK_UNAVAILABLE") throw new Unreachable();
      return fail("mandate", "Mandate signed by the shopper", "This mandate wasn't signed by the shopper's registered key.");
    }
    if (qorAddress(fields.shopper as Address) !== bundle.mandate.shopper) return fail("mandate", "Mandate signed by the shopper", "The mandate names a different shopper than the one who signed it.");
    if (fields.registry !== ctx.registry.toLowerCase()) return fail("mandate", "Mandate signed by the shopper", "This mandate was made for a different receipts contract.");
    if (shopsHash(bundle.mandate.shops) !== fields.shopsHash) return fail("mandate", "Mandate signed by the shopper", "The approved shop list doesn't match the one the shopper signed.");
    if (order && fields.agent !== order[0].toLowerCase()) return fail("mandate", "Mandate signed by the shopper", "The order was placed by an agent the mandate wasn't given to.");
    return pass("mandate", "Mandate signed by the shopper", `Signed by ${bundle.mandate.shopper}, valid until ${formatUtc(fields.expiry)}.`);
  }));

  checks.push(await guard("confirmation", "Confirmation signed by the shop", async () => {
    if (!order) return { id: "confirmation", title: "Confirmation signed by the shop", status: "unknown", detail: "The order could not be read, so the confirmation could not be checked." } as Check;
    const p = bundle.confirmation.text.split("|");
    const [agent, , , shop, itemsHash, amount] = [order[0], order[1], order[2], order[3], order[4], order[5]];
    if (p.length !== 10 || p[3] !== ctx.registry.toLowerCase() || p[4] !== shop.toLowerCase() || p[5] !== orderId || p[6] !== amount.toString() || p[7] !== itemsHash || !/^\d+$/.test(p[8]) || !/^\d+$/.test(p[9])) {
      return fail("confirmation", "Confirmation signed by the shop", "The confirmation isn't for this order, this shop and this amount.");
    }
    const expected = await read<string>(ctx, "confirmText", [shop, orderId, amount, itemsHash, BigInt(p[8]), BigInt(p[9])]);
    if (expected !== bundle.confirmation.text) return fail("confirmation", "Confirmation signed by the shop", "The confirmation text isn't the one the contract builds.");
    const key = await fetchPqKeyStatus({ rest: ctx.rest ?? REST, fetch: ctx.fetchImpl as never, address: qorAddress(shop) }).catch(() => {
      throw new Unreachable();
    });
    const pinned = await read<Hex>(ctx, "shopKeyHash", [shop]);
    const sameKey = key.registered && key.publicKey !== undefined && keccak256(`0x${[...key.publicKey].map((b) => b.toString(16).padStart(2, "0")).join("")}`) === pinned;
    const valid = sameKey && pqVerify(key.publicKey as Uint8Array, messagePqSignBytes(CHAIN_ID, bundle.confirmation.text), fromBase64(bundle.confirmation.signature));
    void agent;
    if (valid && key.possessionProven) return pass("confirmation", "Confirmation signed by the shop", "The shop's ML-DSA-87 signature verifies under the key it registered with.");
    if (!sameKey) return { id: "confirmation", title: "Confirmation signed by the shop", status: "warn", detail: "The shop has changed its signing key since. The registry accepted this confirmation when it was made, so the order stays confirmed, but the signature can't be checked against the key now registered." };
    return fail("confirmation", "Confirmation signed by the shop", "The shop's confirmation signature doesn't verify.");
  }));

  checks.push(await guard("payment", "Payment on chain", async () => {
    if (!order) return { id: "payment", title: "Payment on chain", status: "unknown", detail: "The order could not be read, so the payment could not be checked." } as Check;
    if (order[6] !== bundle.payment.txHash.toLowerCase()) return fail("payment", "Payment on chain", "The payment named in the receipt isn't the one recorded with the order.");
    const payment = await readPayment(order[6], { rest: ctx.rest, fetchImpl: ctx.fetchImpl });
    if (payment.from !== qorAddress(order[0])) return fail("payment", "Payment on chain", "The payment was not sent by the agent that placed the order.");
    if (payment.to !== qorAddress(order[3])) return fail("payment", "Payment on chain", "The payment was not sent to the shop.");
    if (payment.amount !== order[5].toString()) return fail("payment", "Payment on chain", "The payment's amount isn't the order's amount.");
    if (payment.memo !== `receipts:${orderId}`) return fail("payment", "Payment on chain", "The payment's memo doesn't name this order.");
    return pass("payment", "Payment on chain", `${payment.amount} uqor from the agent to the shop, with a memo naming this order.`);
  }));

  checks.push(await guard("cart", "Cart matches the order", async () => {
    if (!order) return { id: "cart", title: "Cart matches the order", status: "unknown", detail: "The order could not be read, so the cart could not be checked." } as Check;
    const hash = keccak256(stringToBytes(canonicalJson({ shop: bundle.cart.shop.toLowerCase(), category: bundle.cart.category, items: bundle.cart.items })));
    if (hash !== order[4]) return fail("cart", "Cart matches the order", "The cart in the receipt isn't the one the order recorded.");
    const total = bundle.cart.items.reduce((sum, i) => sum + BigInt(i.quantity) * BigInt(i.unitPrice), 0n);
    if (total !== order[5] || bundle.cart.shop.toLowerCase() !== order[3].toLowerCase()) return fail("cart", "Cart matches the order", "The cart's total or shop isn't the order's.");
    return pass("cart", "Cart matches the order", "The items, their total and the shop match what the order recorded.");
  }));

  const problem = checks.find((c) => c.status === "fail" || c.status === "unknown");
  if (problem || !order) return { checks, verdict: unverifiedVerdict(problem?.detail ?? "the order could not be read.") };
  const fields = parseMandateText(bundle.mandate.text);
  return { checks, verdict: verdictFor({ fields, shops: bundle.mandate.shops, cart: { shop: order[3], category: bundle.cart.category, amount: order[5] }, placedAt }) };
}
