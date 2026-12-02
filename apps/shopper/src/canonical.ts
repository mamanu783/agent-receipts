import { keccak256, stringToBytes, type Hex } from "viem";

/**
 * Canonical JSON: object keys sorted, no spaces. Only strings, whole numbers, booleans, null, arrays and plain
 * objects are allowed, so the same bundle always gives the same bytes (and the same hash) on every machine.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error("Only whole numbers can be written in a receipt.");
    return String(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  throw new Error("That value cannot be written in a receipt.");
}

/** `keccak256` of the canonical JSON bytes: the hash that is anchored on chain. */
export function hashBundle(bundle: unknown): { bytes: Uint8Array; hash: Hex } {
  const bytes = stringToBytes(canonicalJson(bundle));
  return { bytes, hash: keccak256(bytes) };
}
