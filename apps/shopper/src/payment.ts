import { type Hex } from "viem";
import type { NativeSigner } from "./signer.js";
import { REST } from "./network.js";

export interface Payment {
  txHash: Hex;
  /** `qor1` addresses. */
  from: string;
  to: string;
  /** uqor, as a decimal string. */
  amount: string;
  memo: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** A hybrid-signed bank send used 188,707 gas on testnet; the fee is charged on the limit. */
const PAYMENT_GAS = 230_000;

/**
 * Reads a payment from a REST transaction answer. Only a successful transaction holding exactly one bank send
 * of `uqor` is a payment: anything else is refused, so a transaction that moves money elsewhere cannot pass.
 */
export function parsePayment(answer: unknown, expectedHash: string): Payment {
  const a = answer as { tx?: { body?: { memo?: string; messages?: Record<string, unknown>[] } }; tx_response?: { code?: number; txhash?: string } };
  const response = a?.tx_response;
  const body = a?.tx?.body;
  if (!response || !body) throw new Error("The payment's transaction could not be read.");
  if (response.txhash?.toLowerCase() !== expectedHash.replace(/^0x/, "").toLowerCase()) throw new Error("The chain answered with a different transaction than the one asked for.");
  if (response.code !== 0) throw new Error("The payment's transaction failed on chain.");
  const messages = body.messages ?? [];
  const send = messages[0] as { "@type"?: string; from_address?: string; to_address?: string; amount?: { denom: string; amount: string }[] } | undefined;
  if (messages.length !== 1 || send?.["@type"] !== "/cosmos.bank.v1beta1.MsgSend") throw new Error("The payment's transaction is not a single bank transfer.");
  if (!send.from_address || !send.to_address || send.amount?.length !== 1 || send.amount[0].denom !== "uqor") throw new Error("The payment is not a single transfer of QOR.");
  return { txHash: `0x${expectedHash.replace(/^0x/, "").toLowerCase()}` as Hex, from: send.from_address, to: send.to_address, amount: send.amount[0].amount, memo: body.memo ?? "" };
}

/** Reads a payment by hash, waiting a few seconds for the node to have it. A non-answer is never a result. */
export async function readPayment(txHash: string, rest = REST, attempts = 8): Promise<Payment> {
  const hash = txHash.replace(/^0x/, "").toUpperCase();
  for (let i = 0; ; i++) {
    const res = await fetch(`${rest}/cosmos/tx/v1beta1/txs/${hash}`).catch(() => undefined);
    if (res?.ok) return parsePayment(await res.json(), hash);
    if (i >= attempts - 1) throw new Error("The payment couldn't be read from the testnet, so it can't be checked. Try again in a moment.");
    await sleep(2000);
  }
}

/** Pays the shop in QOR with a native, hybrid-signed transfer, and returns the transaction hash. */
export async function pay(signer: NativeSigner, to: string, amountUqor: bigint, memo: string): Promise<Hex> {
  if (new TextEncoder().encode(memo).length > 256) throw new Error("The payment memo is too long.");
  const message = { typeUrl: "/cosmos.bank.v1beta1.MsgSend", value: { fromAddress: signer.address, toAddress: to, amount: [{ denom: "uqor", amount: amountUqor.toString() }] } };
  const res = await signer.signAndBroadcast([message as never], memo);
  const hash = res.transactionHash;
  if (res.code !== 0 || !hash) throw new Error(`The chain refused the payment (code ${res.code}).`);
  return `0x${hash.toLowerCase()}` as Hex;
}

export { PAYMENT_GAS };
