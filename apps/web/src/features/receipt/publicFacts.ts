import { parseAddress } from "@qorechain/qoresign";
import type { Address, Hex } from "viem";
import { REGISTRY_ABI } from "../../chain/generated/contracts";
import { parsePayment, type Payment } from "../../chain/payment";
import { REST, Unreachable, getJson } from "../../chain/rest";
import { readSealed, type ListClient } from "../disputes/openReceipt";

/** The order as the registry records it: agent, placed at, confirmed, shop, items hash, amount (uqor), payment tx. */
export type OrderTuple = readonly [Address, bigint, boolean, Address, Hex, bigint, Hex];

/** What anyone can read about an anchored receipt without a key file. */
export interface PublicFacts {
  bundleHash: Hex;
  anchoredAt: bigint;
  anchoredBlock: bigint;
  orderId: Hex;
  parties: readonly Address[];
  order: { agent: Address; placedAt: bigint; confirmed: boolean; shop: Address; amount: bigint; paymentTx: Hex };
}

export const isBundleHash = (value: string): value is Hex => /^0x[0-9a-fA-F]{64}$/.test(value);

const read = <T>(client: ListClient, registry: Address, functionName: string, args: readonly unknown[]) =>
  client.readContract({ address: registry, abi: REGISTRY_ABI, functionName, args }).catch(() => {
    throw new Unreachable();
  }) as Promise<T>;

/** The anchor and its order, read from the registry. `undefined` when nothing is anchored under this hash. */
export async function readPublicFacts(client: ListClient, registry: Address, bundleHash: Hex): Promise<PublicFacts | undefined> {
  const status = await read<readonly [bigint, bigint, Hex, readonly Address[]]>(client, registry, "status", [bundleHash]);
  if (status[0] === 0n) return undefined;
  const o = await read<OrderTuple>(client, registry, "orders", [status[2]]);
  return {
    bundleHash,
    anchoredAt: status[0],
    anchoredBlock: status[1],
    orderId: status[2],
    parties: status[3],
    order: { agent: o[0], placedAt: o[1], confirmed: o[2], shop: o[3], amount: o[5], paymentTx: o[6] },
  };
}

/** The public bytes of the sealed receipt: its size and its first characters, never its content. */
export async function readCiphertext(client: ListClient, registry: Address, bundleHash: Hex): Promise<{ size: number; head: string }> {
  const bytes = await readSealed(client, registry, bundleHash);
  return sealedSummary(bytes);
}

export function sealedSummary(bytes: Uint8Array): { size: number; head: string } {
  const head = [...bytes.slice(0, 24)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { size: bytes.length, head };
}

/** 19,915 bytes → "19.4 KB". */
export function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

/** The payment and the block time the chain gives for it. */
export async function readPaymentWithTime(txHash: string, opts: { rest?: string; fetchImpl?: typeof fetch } = {}): Promise<Payment & { time?: bigint }> {
  const hash = txHash.replace(/^0x/, "").toUpperCase();
  if (!/^[0-9A-F]{64}$/.test(hash)) throw new Error("That is not a transaction hash.");
  const answer = await getJson(`/cosmos/tx/v1beta1/txs/${hash}`, opts);
  return { ...parsePayment(answer, hash), time: paymentTime(answer) };
}

/** The transaction's block time from a REST answer (`tx_response.timestamp`), in Unix seconds. */
export function paymentTime(answer: unknown): bigint | undefined {
  const stamp = (answer as { tx_response?: { timestamp?: unknown } })?.tx_response?.timestamp;
  if (typeof stamp !== "string") return undefined;
  const ms = Date.parse(stamp);
  return Number.isFinite(ms) ? BigInt(Math.floor(ms / 1000)) : undefined;
}

/** The same payment rules the dispute centre applies, with its sentences: `undefined` means the payment matches. */
export function paymentProblem(payment: Payment, facts: PublicFacts): string | undefined {
  const { order, orderId } = facts;
  if (payment.from !== parseAddress(order.agent).bech32) return "The payment was not sent by the agent that placed the order.";
  if (payment.to !== parseAddress(order.shop).bech32) return "The payment was not sent to the shop.";
  if (payment.amount !== order.amount.toString()) return "The payment's amount isn't the order's amount.";
  if (payment.memo !== `receipts:${orderId}`) return "The payment's memo doesn't name this order.";
  return undefined;
}

/** Links to the chain's own JSON answers for a transaction and a block, so anyone can check a fact. */
export const restTxUrl = (txHash: string) => `${REST}/cosmos/tx/v1beta1/txs/${txHash.replace(/^0x/, "").toUpperCase()}`;
export const restBlockUrl = (block: bigint) => `${REST}/cosmos/base/tendermint/v1beta1/blocks/${block}`;
