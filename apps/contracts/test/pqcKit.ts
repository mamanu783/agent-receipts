import { messagePqSignBytes, pqKeyFromSeed, pqSign, pqVerify } from "@qorechain/qoresign";
import { artifacts } from "hardhat";
import { encodeAbiParameters, keccak256, toHex, type Address, type Hex } from "viem";

/** Where QoreChain's two PQC precompiles live (lowercase, as the chain documents them). */
export const PQC_VERIFY: Address = "0x0000000000000000000000000000000000000a01";
export const PQC_KEY_STATUS: Address = "0x0000000000000000000000000000000000000a02";

const VERIFY_ABI = [{ type: "function", name: "accept", stateMutability: "nonpayable", inputs: [{ name: "digest", type: "bytes32" }], outputs: [] }] as const;
const STATUS_ABI = [
  {
    type: "function",
    name: "set",
    stateMutability: "nonpayable",
    inputs: [
      { name: "account", type: "address" },
      { name: "registered", type: "bool" },
      { name: "algorithmId", type: "uint8" },
      { name: "pubkey", type: "bytes" },
      { name: "possessionProven", type: "bool" },
    ],
    outputs: [],
  },
] as const;

interface Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}
interface Writer {
  writeContract(args: { address: Address; abi: readonly unknown[]; functionName: string; args: readonly unknown[] }): Promise<Hex>;
}

/** Puts the two test doubles' runtime code at the precompile addresses of a simulated network. */
export async function installPqcDoubles(provider: Provider): Promise<void> {
  const verify = await artifacts.readArtifact("PqcVerifyDouble");
  const status = await artifacts.readArtifact("PqcKeyStatusDouble");
  await provider.request({ method: "hardhat_setCode", params: [PQC_VERIFY, verify.deployedBytecode] });
  await provider.request({ method: "hardhat_setCode", params: [PQC_KEY_STATUS, status.deployedBytecode] });
}

export interface StatusOverrides {
  registered?: boolean;
  algorithmId?: number;
  pubkey?: Hex;
  possessionProven?: boolean;
}

/**
 * An account with a throwaway ML-DSA-87 key registered in the key-status double. `sign` makes a real signature
 * over the bytes QoreX signs, checks it off chain, and records it so the verify double accepts exactly that input.
 */
export async function createSigner(args: { writer: Writer; account: Address; seed: Uint8Array }) {
  const key = pqKeyFromSeed(args.seed);
  const pubkeyHex = toHex(key.publicKey);
  const set = (o: StatusOverrides = {}) =>
    args.writer.writeContract({
      address: PQC_KEY_STATUS,
      abi: STATUS_ABI,
      functionName: "set",
      args: [args.account, o.registered ?? true, o.algorithmId ?? 1, o.pubkey ?? pubkeyHex, o.possessionProven ?? true],
    });
  await set();
  return {
    keyHash: keccak256(pubkeyHex),
    pubkeyHex,
    setStatus: set,
    async sign(chainId: string, text: string) {
      const message = messagePqSignBytes(chainId, text);
      const signature = pqSign(key.secretKey, message);
      if (!pqVerify(key.publicKey, message, signature)) throw new Error("the test signature does not verify");
      const digest = keccak256(encodeAbiParameters([{ type: "bytes" }, { type: "bytes" }, { type: "bytes" }], [pubkeyHex, toHex(signature), toHex(message)]));
      await args.writer.writeContract({ address: PQC_VERIFY, abi: VERIFY_ABI, functionName: "accept", args: [digest] });
      return { signatureHex: toHex(signature), text };
    },
  };
}
