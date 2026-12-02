import { deriveClassicalKey, signMessage, toBase64, type MessageSignature } from "@qorechain/qoresign";
import { deriveUnifiedAccount } from "@qorechain/sdk";
import { shopsHash, type MandateFile } from "../src/mandate.js";
import { approvalText } from "../src/texts.js";

/** The well-known public test phrase of the Hardhat tools; it controls no real funds. */
export const TEST_PHRASE = "test test test test test test test test test test test junk";
export const REGISTRY = "0x00000000000000000000000000000000000000a1";
export const SHOP = "0x00000000000000000000000000000000000000b2";
export const PROVIDER = "0x00000000000000000000000000000000000000b4";
export const AGENT = "0x00000000000000000000000000000000000000b3";

/** A shopper account with throwaway keys, and a REST answer that reports its registered ML-DSA key. */
export async function shopperAccount(index = 1) {
  const account = await deriveUnifiedAccount(TEST_PHRASE, index);
  const classicalKey = deriveClassicalKey({ mnemonic: TEST_PHRASE, type: "eth_secp256k1", index });
  const fakeFetch = (async (url: string) => {
    const wanted = `/qorechain/pqc/v1/account/${account.cosmos}`;
    if (!String(url).endsWith(wanted)) return new Response("{}", { status: 404 });
    return Response.json({
      found: true,
      account: { address: account.cosmos, public_key: toBase64(account.pqc.publicKey), algorithm_id: 1, key_type: "hybrid", possession_proven: true },
    });
  }) as unknown as typeof fetch;
  return { account, classicalKey, fakeFetch };
}

export interface MandateInput {
  max?: bigint;
  category?: string;
  shops?: string[];
  expiry?: bigint;
  agent?: string;
  registry?: string;
}

/** A mandate signed the way QoreX signs one: both signature layers over the text. */
export async function signedMandate(input: MandateInput = {}, index = 1): Promise<{ file: MandateFile; fakeFetch: typeof fetch }> {
  const { account, classicalKey, fakeFetch } = await shopperAccount(index);
  const shops = input.shops ?? [SHOP];
  const text = approvalText("receipts-v1", "mandate", [
    input.registry ?? REGISTRY,
    account.evm.toLowerCase(),
    input.agent ?? AGENT,
    input.max ?? 1_000_000n,
    input.category ?? "groceries",
    shopsHash(shops),
    input.expiry ?? 4_000_000_000n,
    1n,
  ]);
  const signature: MessageSignature = signMessage({ chainId: "qorechain-diana", signer: account.cosmos, data: text, classicalKey, pqKey: account.pqc });
  return { file: { kind: "agent-receipts-mandate", version: 1, text, signature, shopper: account.cosmos, shops }, fakeFetch };
}
