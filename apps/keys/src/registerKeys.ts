import { StargateClient } from "@cosmjs/stargate";
import { describeKemRegistryError, sealKeysFromSeed, sealSeedFromMnemonic, signRecipientCard, verifyRecipientCard, type RecipientCard } from "@qorechain/qoreseal";
import { fetchKemKey } from "@qorechain/qoreseal/network";
import { deriveClassicalKey, parseAddress } from "@qorechain/qoresign";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { EthNativeSigner, KEM_ALGORITHM_ML_KEM_1024, buildRegisterPqcKeyMsg, deriveUnifiedAccount, msg, signProofOfPossession } from "@qorechain/sdk";
import { keyFileFromSeed, type KeyFile } from "./keyFile.js";
import { CHAIN_ID, REST, RPC } from "./network.js";

/**
 * Gas limits close to what the two registrations used on testnet (297,000 and 269,000), because the fee is
 * charged on the limit. A refused transaction says so, and the caller can run the tool again.
 */
const GAS = { pqcKey: 340_000, kemKey: 300_000 } as const;
const GAS_PRICE_UQOR = 0.15;

export interface Registration {
  address: string;
  evmAddress: string;
  card: RecipientCard;
  keyFile: KeyFile;
  /** `undefined` when the key was already registered. */
  pqcTxHash?: string;
  kemTxHash?: string;
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Reads until `done` holds, a few times over about ten seconds: a REST node can be a block behind the broadcast. */
async function readUntil<T>(read: () => Promise<T>, done: (v: T) => boolean): Promise<T> {
  let value = await read();
  for (let i = 0; i < 5 && !done(value); i++) {
    await sleep(2000);
    value = await read();
  }
  return value;
}

/**
 * Registers the account's ML-DSA-87 key (if it has none) and its ML-KEM-1024 key on chain, and signs its recipient
 * card with both signing keys. The account is the one QoreX shows for this phrase (`m/44'/60'/0'/0/<index>`); the
 * tool stops if `expectedAddress` is another account. The recovery phrase is only held in memory.
 */
export async function registerKeys(input: { mnemonic: string; index: number; expectedAddress: string }): Promise<Registration> {
  const account = await deriveUnifiedAccount(input.mnemonic, input.index);
  if (parseAddress(input.expectedAddress).bech32 !== account.cosmos) {
    throw new Error(`The recovery phrase gives ${account.cosmos} at index ${input.index}, not ${input.expectedAddress}.`);
  }
  const seed = sealSeedFromMnemonic({ mnemonic: input.mnemonic, index: input.index });
  const keys = sealKeysFromSeed(seed);
  const who = { rest: REST, address: account.cosmos };
  const transport = await StargateClient.connect(RPC);

  async function send(step: "signing key" | "encryption key", mode: "classical" | "hybrid", message: unknown, gas: number): Promise<string> {
    const info = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${account.cosmos}`);
    if (!info.ok) throw new Error(`${account.cosmos} is not on chain yet: fund it first (HTTP ${info.status}).`);
    const body = (await info.json()) as { account?: { base_account?: Record<string, string> } & Record<string, string> };
    const base = body.account?.base_account ?? body.account ?? {};
    const signer = new EthNativeSigner(account, { signMode: mode, rest: REST });
    const fee = { amount: [{ denom: "uqor", amount: String(Math.ceil(gas * GAS_PRICE_UQOR)) }], gas: String(gas) };
    try {
      const res = await signer.signAndBroadcast(transport, { chainId: CHAIN_ID, accountNumber: BigInt(base.account_number ?? "0"), sequence: BigInt(base.sequence ?? "0"), messages: [message as never], fee, memo: "" });
      if (res.code !== 0) throw new Error(`code ${res.code}`);
      return res.transactionHash;
    } catch (error) {
      const e = error as { code?: number; codespace?: string; message?: string };
      const reason = (e.codespace && e.code !== undefined ? describeKemRegistryError(e.codespace, e.code) : undefined) ?? e.message ?? "unknown";
      throw new Error(`The chain refused the ${step} registration: ${reason}`);
    }
  }

  try {
    let pqcTxHash: string | undefined;
    if (!(await fetchPqKeyStatus(who)).registered) {
      const proof = signProofOfPossession({ chainId: CHAIN_ID, account: account.cosmos, keypair: account.pqc });
      pqcTxHash = await send("signing key", "classical", buildRegisterPqcKeyMsg(account.cosmos, { pqcKeypair: account.pqc, proofOfPossession: proof }), GAS.pqcKey);
    }
    const pq = await readUntil(() => fetchPqKeyStatus(who), (s) => s.registered && s.publicKey !== undefined);
    if (!pq.publicKey || !sameBytes(pq.publicKey, account.pqc.publicKey)) throw new Error(`${account.cosmos} has a different signing key on chain than this recovery phrase gives.`);

    const isOurs = (k: { registered: boolean; publicKey?: Uint8Array }) => k.registered && !!k.publicKey && sameBytes(k.publicKey, keys.mlkemPublicKey);
    let kemTxHash: string | undefined;
    if (!isOurs(await fetchKemKey(who))) {
      kemTxHash = await send("encryption key", "hybrid", msg.pqc.registerKemKey({ sender: account.cosmos, algorithmId: KEM_ALGORITHM_ML_KEM_1024, publicKey: keys.mlkemPublicKey }), GAS.kemKey);
    }
    if (!isOurs(await readUntil(() => fetchKemKey(who), isOurs))) throw new Error(`The chain does not show the new encryption key for ${account.cosmos}.`);

    const classical = deriveClassicalKey({ mnemonic: input.mnemonic, type: "eth_secp256k1", index: input.index });
    const card = signRecipientCard({ chainId: CHAIN_ID, address: account.cosmos, keys, classicalKey: classical, pqKey: { secretKey: account.pqc.secretKey } });
    verifyRecipientCard({ card, chainId: CHAIN_ID, address: account.cosmos, pqPublicKey: pq.publicKey, mlkemPublicKey: keys.mlkemPublicKey });
    return { address: account.cosmos, evmAddress: account.evm, card, keyFile: keyFileFromSeed({ address: account.cosmos, chainId: CHAIN_ID, index: input.index, seed }), pqcTxHash, kemTxHash };
  } finally {
    transport.disconnect();
  }
}
