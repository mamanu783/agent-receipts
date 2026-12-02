import { fromBase64, type MessageSignature } from "@qorechain/qoresign";

/** The part of QoreX's `window.qorex.native` this app uses (documented in QoreX's dApp guide). */
interface QorexNative {
  capabilities?: string[];
  enable(chainId: string): Promise<unknown>;
  getKey(chainId: string): Promise<{ bech32Address: string }>;
  signArbitrary(chainId: string, signer: string, data: string): Promise<unknown>;
}

const ML_DSA_87_SIGNATURE_BYTES = 4627;
const MAX_TEXT_BYTES = 4096;

const native = (): QorexNative | undefined => (globalThis as { qorex?: { native?: QorexNative } }).qorex?.native;

/** Whether QoreX is here and can sign a message (app 1.2.0 has the method but declares no capabilities). */
export function detectQorex(): { present: boolean; canSignText: boolean } {
  const q = native();
  return { present: q !== undefined, canSignText: q !== undefined && (q.capabilities?.includes("signArbitrary") === true || typeof q.signArbitrary === "function") };
}

/** A person-readable reason for a QoreX refusal (codes 4001 and 4100 are documented in QoreX's dApp guide). */
function explainQorexError(error: unknown): Error {
  const e = error as { code?: number; reason?: string; message?: string };
  if (e?.code === 4001) return new Error("You declined in QoreX, so nothing was signed.");
  if (e?.code === 4100 && e.reason === "pqc-key-missing") return new Error("This account has no registered signing key yet. Send any transaction from QoreX once, then try again.");
  if (e?.code === 4100) return new Error("QoreX doesn't allow this account to sign here. Use an account imported from a recovery phrase (coin type 60).");
  return new Error("QoreX couldn't sign this. Check that it is unlocked and on the testnet, then try again.");
}

/**
 * Asks QoreX to sign a readable text with the account's classical key and ML-DSA-87. The text is checked here
 * first (QoreX refuses anything else), and the answer must hold both signature layers before it is returned.
 */
export async function signText(args: { chainId: string; signer: string; text: string }): Promise<MessageSignature> {
  const bytes = new TextEncoder().encode(args.text).length;
  if (bytes < 1 || bytes > MAX_TEXT_BYTES) throw new Error("The text to sign must be between 1 and 4,096 bytes.");
  if (args.text.startsWith("qorechain-")) throw new Error("The text to sign cannot start with another QoreChain signing domain.");
  const q = native();
  if (!q || !detectQorex().canSignText) throw new Error("QoreX isn't available here, or it is too old to sign messages. Open this page in QoreX on the testnet.");
  let answer: unknown;
  try {
    await q.enable(args.chainId);
    const key = await q.getKey(args.chainId);
    if (key.bech32Address !== args.signer) throw new Error("QoreX is showing a different account than the one connected here. Select the same account in both.");
    answer = await q.signArbitrary(args.chainId, args.signer, args.text);
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("QoreX is showing")) throw error;
    throw explainQorexError(error);
  }
  const s = answer as Partial<MessageSignature> | null;
  let pqBytes = 0;
  try {
    pqBytes = s?.pq?.signature ? fromBase64(s.pq.signature).length : 0;
  } catch {
    pqBytes = 0;
  }
  if (!s || s.signatureType !== "ml-dsa-87-hybrid" || !s.classical || pqBytes !== ML_DSA_87_SIGNATURE_BYTES) {
    throw new Error("QoreX answered with a signature that doesn't have both the classical and the ML-DSA-87 part, so it was not used.");
  }
  return s as MessageSignature;
}
