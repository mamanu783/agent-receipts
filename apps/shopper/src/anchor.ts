import { findCard, isCardProblem } from "./cards.js";
import { sealToParties } from "./seal.js";
import { parseAddress } from "@qorechain/qoresign";
import { keccak256, stringToBytes, type Address, type Hex } from "viem";
import type { UnifiedAccount } from "@qorechain/sdk";
import { hashBundle } from "./canonical.js";
import type { Bundle } from "./bundle.js";
import { CHAIN_ID, PURPOSE, REST } from "./network.js";
import { explainRevert } from "./refusals.js";
import { REGISTRY_ABI, publicClient, registryAddress, walletFor } from "./registry.js";

/** The largest receipt plaintext the agent seals (the contract caps the sealed bytes at 64 KiB). */
export const MAX_BUNDLE_BYTES = 48 * 1024;

export type PartyCard = Awaited<ReturnType<typeof findCard>>["card"];

/** Reads each party's published card; a party without one is named in plain English. */
export async function readCards(parties: readonly { role: string; address: Address }[]): Promise<{ address: Address; card: PartyCard }[]> {
  const out: { address: Address; card: PartyCard }[] = [];
  for (const party of parties) {
    try {
      const { card } = await findCard(publicClient as never, registryAddress(), party.address);
      out.push({ address: party.address, card });
    } catch (error) {
      if (isCardProblem(error)) {
        const missing = (error as { reason?: string }).reason === "not-published";
        throw new Error(missing ? `The ${party.role} hasn't published an encryption card yet, so the receipt can't be sealed to them.` : `The ${party.role}'s encryption card can't be used: ${error.message}`);
      }
      throw new Error("The testnet isn't answering, so the cards couldn't be read. Try again in a moment.");
    }
  }
  return out;
}

export interface Anchored {
  bundleHash: Hex;
  txHash: Hex;
  block: bigint;
  gasUsed: bigint;
  plaintextBytes: number;
  sealedBytes: number;
}

/** Seals the receipt to every party and anchors its hash, with the sealed bytes in the event. */
export async function sealAndAnchor(
  account: UnifiedAccount,
  orderId: Hex,
  bundle: Bundle,
  recipients: { address: Address; card: PartyCard }[],
  maxFeePerGas: bigint,
  gasLimit?: bigint,
): Promise<Anchored> {
  const { bytes, hash } = hashBundle(bundle);
  const envelope = await sealToParties({ rest: REST, chainId: CHAIN_ID, purpose: PURPOSE, recipients: recipients.map((r) => ({ address: parseAddress(r.address).bech32, card: r.card })), plaintext: bytes, maxBytes: MAX_BUNDLE_BYTES });
  const sealed = `0x${Buffer.from(envelope).toString("hex")}` as Hex;
  const args = [orderId, hash, recipients.map((r) => r.address), keccak256(stringToBytes(bundle.mandate.text)), bundle.payment.txHash, sealed] as const;
  const params = { address: registryAddress(), abi: REGISTRY_ABI, functionName: "anchor", args, account: account.evm as Address } as const;
  try {
    await publicClient.simulateContract(params);
  } catch (error) {
    throw new Error(explainRevert(error));
  }
  const gas = gasLimit ?? ((await publicClient.estimateContractGas(params)) * 115n) / 100n;
  const txHash = await walletFor(account).writeContract({ address: registryAddress(), abi: REGISTRY_ABI, functionName: "anchor", args, gas, maxFeePerGas });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error("The registry refused the receipt.");
  return { bundleHash: hash, txHash, block: receipt.blockNumber, gasUsed: receipt.gasUsed, plaintextBytes: bytes.length, sealedBytes: envelope.length };
}
