import { fetchEvmWindow, openEvmWindowMsg } from "@qorechain/sdk";
import type { NativeSigner } from "./signer.js";

type Window = Awaited<ReturnType<typeof fetchEvmWindow>>;

export type RenewalReason = "missing" | "expired" | "targets-changed" | "few-blocks" | "few-txs" | "little-value";

/** A window is renewed when what is left of it falls below these. */
export interface Thresholds {
  minBlocks: bigint;
  minTxs: bigint;
  /** uqor: the window counts each transaction's value plus its maximum fee. */
  minValueUqor: bigint;
}

export interface WindowRequest {
  rest: string;
  /** The account that sends the EVM transactions; the window is on it and it signs the opening. */
  account: NativeSigner;
  /** The only contracts the window admits. A window is never opened without a list. */
  targets: readonly string[];
  blocks: bigint;
  maxTxs: bigint;
  maxValueUqor: bigint;
  thresholds: Thresholds;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const MAX_BLOCKS = 17_280n;
const MAX_TXS = 1_000n;
const MAX_TARGETS = 16;

/** Whether the current window must be replaced to serve `targets`, and why. Pure; no network. */
export function renewalReason(current: Window, targets: readonly string[], t: Thresholds): RenewalReason | null {
  if (!current.found) return "missing";
  if (!current.live) return "expired";
  const have = new Set(current.allowedTargets.map((a) => a.toLowerCase()));
  if (current.nativeOnly || have.size !== targets.length || !targets.every((a) => have.has(a))) return "targets-changed";
  if (current.remainingBlocks < t.minBlocks) return "few-blocks";
  if (current.remainingTxs < t.minTxs) return "few-txs";
  if (current.remainingValue < t.minValueUqor) return "little-value";
  return null;
}

/**
 * Opens a window on the account that lists only the given contracts, unless the current one already serves them
 * with enough left. A new window replaces the old one and advances the account's EVM nonce.
 */
export async function ensureWindow(req: WindowRequest): Promise<{ renewed: RenewalReason | null; window: Window }> {
  if (req.targets.length === 0 || req.targets.length > MAX_TARGETS || !req.targets.every((a) => ADDRESS.test(a))) {
    throw new Error("A window needs between one and sixteen contract addresses; one without a list is never opened.");
  }
  if (req.blocks < 1n || req.blocks > MAX_BLOCKS || req.maxTxs < 1n || req.maxTxs > MAX_TXS || req.maxValueUqor <= 0n) {
    throw new Error("The window's size is outside what the chain allows.");
  }
  const targets = req.targets.map((a) => a.toLowerCase());
  const current = await fetchEvmWindow({ rest: req.rest, address: req.account.address });
  const renewed = renewalReason(current, targets, req.thresholds);
  if (!renewed) return { renewed, window: current };
  const message = openEvmWindowMsg({ sender: req.account.address, blocks: req.blocks, maxTxs: req.maxTxs, maxValue: req.maxValueUqor, allowedTargets: targets });
  const sent = await req.account.signAndBroadcast([message as never], "open window");
  if (sent.code !== 0) throw new Error(`The chain refused to open the window (code ${sent.code}).`);
  return { renewed, window: await fetchEvmWindow({ rest: req.rest, address: req.account.address }) };
}
