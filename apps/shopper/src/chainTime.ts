import { REST } from "./network.js";

/** A newest block older than this means the node is stale or the testnet has stopped. */
const MAX_AGE_SECONDS = 600;

/**
 * The time of the newest block, in seconds. It refuses when the node's newest block is far from this
 * device's clock, so an expiry is never judged against a frozen or wrong time.
 */
export async function chainNow(rest = REST, localNow = () => Date.now()): Promise<bigint> {
  const res = await fetch(`${rest}/cosmos/base/tendermint/v1beta1/blocks/latest`).catch(() => undefined);
  if (!res?.ok) throw new Error("The testnet isn't answering, so the time on chain couldn't be read. Try again in a moment.");
  const time = ((await res.json()) as { block?: { header?: { time?: string } } }).block?.header?.time;
  const seconds = time ? Math.floor(Date.parse(time) / 1000) : Number.NaN;
  if (!Number.isFinite(seconds)) throw new Error("The testnet's newest block has no time, so it can't be trusted.");
  if (Math.abs(localNow() / 1000 - seconds) > MAX_AGE_SECONDS) {
    throw new Error("The testnet's newest block is more than ten minutes away from this device's clock. Check the date and time on this device, then try again.");
  }
  return BigInt(seconds);
}
