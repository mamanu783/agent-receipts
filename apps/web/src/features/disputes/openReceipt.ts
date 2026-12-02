import { envelopeFromText, isQoreSealError, open, parseEnvelope } from "@qorechain/qoreseal";
import { hexToBytes, type Address, type Hex } from "viem";
import { REGISTRY_ABI } from "../../chain/generated/contracts";
import { keysFromKeyFile, parseKeyFile } from "../../chain/keyFile";
import { PURPOSE, CHAIN_ID, Unreachable } from "../../chain/rest";

/** The largest sealed receipt the page reads (the contract caps it at 64 KiB). */
export const MAX_SEALED_BYTES = 65_536;
/** The largest key file the page reads: a key file is about 230 bytes. */
export const MAX_KEY_FILE_BYTES = 4096;
const PAGE = 100n;

export interface ListClient {
  readContract(args: { address: Address; abi: typeof REGISTRY_ABI; functionName: string; args?: readonly unknown[] }): Promise<unknown>;
  getContractEvents(args: Record<string, unknown>): Promise<readonly { args: Record<string, unknown> }[]>;
}

const read = <T>(client: ListClient, registry: Address, functionName: string, args: readonly unknown[]) =>
  client.readContract({ address: registry, abi: REGISTRY_ABI, functionName, args }).catch(() => {
    throw new Unreachable();
  }) as Promise<T>;

/**
 * Every bundle anchored for the party, oldest first. The contract's own list is read to its count and the pages
 * must add up to it: a short answer is a failure to read, never an empty list.
 */
export async function listReceipts(client: ListClient, registry: Address, party: Address): Promise<Hex[]> {
  const count = await read<bigint>(client, registry, "partyBundleCount", [party]);
  const out: Hex[] = [];
  for (let offset = 0n; offset < count; offset += PAGE) {
    out.push(...(await read<Hex[]>(client, registry, "partyBundles", [party, offset, PAGE])));
  }
  if (BigInt(out.length) !== count) throw new Unreachable();
  return out;
}

/** The sealed bytes of an anchored bundle, read from the one block its anchor was recorded in. */
export async function readSealed(client: ListClient, registry: Address, bundleHash: Hex): Promise<Uint8Array> {
  const status = await read<readonly [bigint, bigint]>(client, registry, "status", [bundleHash]);
  if (status[0] === 0n) throw new Error("This receipt doesn't match what was anchored on chain.");
  const block = status[1];
  const events = await client
    .getContractEvents({ address: registry, abi: REGISTRY_ABI, eventName: "Anchored", args: { bundleHash }, fromBlock: block, toBlock: block })
    .catch(() => {
      throw new Unreachable();
    });
  const sealed = events[0]?.args.sealedBundle as Hex | undefined;
  if (!sealed) throw new Unreachable();
  return hexToBytes(sealed);
}

/** The AES-256-GCM tag at the end of an envelope's payload. */
const TAG_BYTES = 16;

/**
 * Opens a sealed receipt with the person's key file, here on their device. The envelope's own size is checked
 * before anything is decrypted. Refusals are plain English.
 */
export function openSealed(sealed: Uint8Array | string, keyFileText: string): Uint8Array {
  const file = parseKeyFile(keyFileText);
  if (file.chainId !== CHAIN_ID) throw new Error(`This key file is for chain ${file.chainId}, not ${CHAIN_ID}.`);
  let envelope: Uint8Array;
  try {
    envelope = typeof sealed === "string" ? envelopeFromText(sealed.trim()) : sealed;
    if (parseEnvelope(envelope).ciphertext.length - TAG_BYTES > MAX_SEALED_BYTES) throw new Error("too large");
  } catch {
    throw new Error("This is not a sealed receipt.");
  }
  try {
    return open({ chainId: CHAIN_ID, purpose: PURPOSE, envelope, keys: keysFromKeyFile(file) });
  } catch (error) {
    if (isQoreSealError(error, "NOT_A_RECIPIENT")) throw new Error("This receipt isn't sealed to you.");
    if (isQoreSealError(error, "DECRYPTION_FAILED")) throw new Error("This receipt was changed after it was sealed, or it isn't for you.");
    throw new Error("This is not a sealed receipt.");
  }
}
