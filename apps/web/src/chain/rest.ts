/** QoreChain REST calls, straight from the browser (the public endpoints allow cross-origin reads). */
export const CHAIN_ID = "qorechain-diana";
export const EVM_CHAIN_ID = 9800;
export const REST = "https://api-testnet.qore.host";
/** The sealing purpose; an envelope made for another app does not open here. */
export const PURPOSE = "agent-receipts/v1";
const DEFAULT_MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 10_000;

/** The testnet did not answer (or answered nonsense). It is never a "no" and never a "yes". */
export class Unreachable extends Error {
  constructor() {
    super("The testnet isn't answering, so this couldn't be checked. Try again in a moment.");
    this.name = "Unreachable";
  }
}

/** Reads a response body in chunks and stops at the limit, so a huge or endless body is never held in memory. */
async function readCapped(res: Response, maxBytes: number): Promise<string> {
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new Unreachable();
  if (!res.body) return res.text();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Unreachable();
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return new TextDecoder().decode(all);
}

/** GET a JSON answer from the REST API. Any failure, timeout, bad status or oversized body is `Unreachable`. */
export async function getJson(path: string, opts: { rest?: string; maxBytes?: number; fetchImpl?: typeof fetch } = {}): Promise<unknown> {
  const doFetch = opts.fetchImpl ?? fetch;
  try {
    const res = await doFetch(`${opts.rest ?? REST}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS), credentials: "omit", referrerPolicy: "no-referrer" });
    if (!res.ok) throw new Unreachable();
    return JSON.parse(await readCapped(res, opts.maxBytes ?? DEFAULT_MAX_BYTES));
  } catch {
    throw new Unreachable();
  }
}

/** A newest block older than this means the node is stale or the testnet has stopped. */
export const MAX_BLOCK_AGE_SECONDS = 600;

/** The time of the newest block in seconds; refuses a block far from this device's clock. */
export async function chainNow(opts: { rest?: string; fetchImpl?: typeof fetch; localNow?: () => number } = {}): Promise<bigint> {
  const answer = (await getJson("/cosmos/base/tendermint/v1beta1/blocks/latest", opts)) as { block?: { header?: { time?: string } } };
  const seconds = answer.block?.header?.time ? Math.floor(Date.parse(answer.block.header.time) / 1000) : Number.NaN;
  if (!Number.isFinite(seconds)) throw new Unreachable();
  const local = (opts.localNow ?? Date.now)() / 1000;
  if (Math.abs(local - seconds) > MAX_BLOCK_AGE_SECONDS) {
    throw new Error("The testnet's newest block is more than ten minutes away from this device's clock. Check your device's date and time, then try again.");
  }
  return BigInt(seconds);
}
