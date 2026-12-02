import { SEED_LENGTH, fromHex, sealKeysFromSeed, toHex, type SealKeyPair } from "@qorechain/qoreseal";
import { parseAddress } from "@qorechain/qoresign";

export const KEY_FILE_KIND = "agent-receipts-key";
const FIELDS = ["kind", "version", "address", "chainId", "index", "seed"] as const;
const CHAIN_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;
const SEED_RE = /^[0-9a-f]{64}$/;
const MAX_INDEX = 0x7fffffff;

/**
 * One account's encryption seed. It stays on the user's device: whoever holds it can open everything sealed to the
 * account's current key. It never holds a recovery phrase.
 */
export interface KeyFile {
  kind: typeof KEY_FILE_KIND;
  version: 1;
  /** The account's `qor1…` address. */
  address: string;
  chainId: string;
  /** The index given to `sealSeedFromMnemonic`; the same phrase and index make the file again. */
  index: number;
  /** The 32-byte seed, 64 lowercase hex characters. */
  seed: string;
}

const refuse = (why: string) => new Error(why);

/** The file as it is saved: only the known fields, in a fixed order. */
export function keyFileText(file: KeyFile): string {
  const checked = parseKeyFile(file);
  return `${JSON.stringify(Object.fromEntries(FIELDS.map((f) => [f, checked[f]])), null, 2)}\n`;
}

/** `<qor1 address>.sealkey.json`, the name a key file is saved under. */
export const keyFileName = (address: string): string => `${parseAddress(address).bech32}.sealkey.json`;

export function keyFileFromSeed(input: { address: string; chainId: string; index: number; seed: Uint8Array }): KeyFile {
  if (input.seed.length !== SEED_LENGTH) throw refuse(`The seed must be ${SEED_LENGTH} bytes.`);
  return parseKeyFile({ kind: KEY_FILE_KIND, version: 1, address: parseAddress(input.address).bech32, chainId: input.chainId, index: input.index, seed: toHex(input.seed) });
}

/** Reads and checks a key file (its text or the parsed object). Any field it should not have is refused. */
export function parseKeyFile(input: string | object): KeyFile {
  let value: unknown = input;
  if (typeof input === "string") {
    try {
      value = JSON.parse(input);
    } catch {
      throw refuse("This is not a key file: it is not JSON.");
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw refuse("This is not a key file.");
  const v = value as Record<string, unknown>;
  const extra = Object.keys(v).filter((k) => !(FIELDS as readonly string[]).includes(k));
  if (extra.length > 0) throw refuse(`A key file holds only ${FIELDS.join(", ")}; this one also has ${extra.join(", ")}.`);
  if (v.kind !== KEY_FILE_KIND || v.version !== 1) throw refuse("This is not a key file for this app.");
  if (typeof v.chainId !== "string" || !CHAIN_ID_RE.test(v.chainId)) throw refuse("The key file's chain id is not valid.");
  if (typeof v.seed !== "string" || !SEED_RE.test(v.seed)) throw refuse("The key file's seed must be 64 lowercase hex characters.");
  if (typeof v.index !== "number" || !Number.isInteger(v.index) || v.index < 0 || v.index > MAX_INDEX) throw refuse("The key file's index must be a whole number from 0 to 2147483647.");
  let address: string;
  try {
    address = parseAddress(String(v.address)).bech32;
  } catch {
    throw refuse("The key file's address is not a QoreChain address.");
  }
  if (address !== v.address) throw refuse("The key file's address must be in qor1 form.");
  return { kind: KEY_FILE_KIND, version: 1, address, chainId: v.chainId, index: v.index, seed: v.seed };
}

/** The ML-KEM-1024 and X25519 key pairs the key file's seed gives. */
export const keysFromKeyFile = (file: KeyFile): SealKeyPair => sealKeysFromSeed(fromHex(file.seed));
