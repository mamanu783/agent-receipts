import { Unreachable, getJson } from "./rest";

export interface Payment {
  txHash: string;
  /** `qor1` addresses. */
  from: string;
  to: string;
  /** uqor, as a decimal string. */
  amount: string;
  memo: string;
}

/**
 * Reads a payment from a REST transaction answer. Only a successful transaction holding exactly one bank send
 * of `uqor` counts: anything else is refused, so a transaction that moves money elsewhere cannot pass.
 */
export function parsePayment(answer: unknown, expectedHash: string): Payment {
  const a = answer as { tx?: { body?: { memo?: string; messages?: Record<string, unknown>[] } }; tx_response?: { code?: number; txhash?: string } };
  const response = a?.tx_response;
  const body = a?.tx?.body;
  if (!response || !body) throw new Error("The payment's transaction could not be read.");
  const want = expectedHash.replace(/^0x/, "").toLowerCase();
  if (response.txhash?.toLowerCase() !== want) throw new Error("The chain answered with a different transaction than the one asked for.");
  if (response.code !== 0) throw new Error("The payment's transaction failed on chain.");
  const messages = body.messages ?? [];
  const send = messages[0] as { "@type"?: string; from_address?: string; to_address?: string; amount?: { denom: string; amount: string }[] } | undefined;
  if (messages.length !== 1 || send?.["@type"] !== "/cosmos.bank.v1beta1.MsgSend") throw new Error("The payment's transaction is not a single bank transfer.");
  if (!send.from_address || !send.to_address || send.amount?.length !== 1 || send.amount[0].denom !== "uqor") throw new Error("The payment is not a single transfer of QOR.");
  return { txHash: `0x${want}`, from: send.from_address, to: send.to_address, amount: send.amount[0].amount, memo: body.memo ?? "" };
}

/** Reads a payment by transaction hash. A node that does not answer is `Unreachable`, never a verdict. */
export async function readPayment(txHash: string, opts: { rest?: string; fetchImpl?: typeof fetch } = {}): Promise<Payment> {
  const hash = txHash.replace(/^0x/, "").toUpperCase();
  if (!/^[0-9A-F]{64}$/.test(hash)) throw new Error("That is not a transaction hash.");
  const answer = await getJson(`/cosmos/tx/v1beta1/txs/${hash}`, opts);
  return parsePayment(answer, hash);
}

export { Unreachable };
