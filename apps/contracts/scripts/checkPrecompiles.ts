/**
 * Live check of QoreChain's PQC precompiles on testnet with plain eth_call. A state override makes the
 * precompiles return empty data, so none is ever passed. An empty answer is reported as inactive, never as ok.
 *
 * Usage: pnpm check:precompiles [0x-address]   (default: the testnet deployer)
 */
import { createPublicClient, decodeFunctionResult, encodeFunctionData, http, parseAbi, stringToHex, toHex, type Address, type Hex } from "viem";

/** QoreChain's two PQC precompiles, written in lowercase as the chain documents them. */
const PQC_VERIFY_ADDRESS: Address = "0x0000000000000000000000000000000000000a01";
const PQC_KEY_STATUS_ADDRESS: Address = "0x0000000000000000000000000000000000000a02";
const ML_DSA_87_PUBLIC_KEY_LENGTH = 2592;
const ML_DSA_87_SIGNATURE_LENGTH = 4627;
const IQORE_PQC_ABI = parseAbi([
  "function pqcVerify(bytes pubkey, bytes signature, bytes message) view returns (bool)",
  "function pqcKeyStatus(address account) view returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)",
]);

const RPC_URL = "https://evm-testnet.qore.host";
const DEFAULT_TARGET: Address = "0x2740B866C492C19D8Af61DB76F7811826c734E34";

const client = createPublicClient({ transport: http(RPC_URL) });

async function call(to: Address, data: Hex): Promise<Hex | Error> {
  try {
    return (await client.call({ to, data })).data ?? "0x";
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error));
  }
}

async function main(): Promise<void> {
  const target = (process.argv[2] ?? DEFAULT_TARGET) as Address;
  if (!/^0x[0-9a-fA-F]{40}$/.test(target)) throw new Error("Pass a 0x address.");
  console.log(`RPC ${RPC_URL}, chain ${await client.getChainId()}, block ${await client.getBlockNumber()}`);

  let failed = false;
  const status = await call(PQC_KEY_STATUS_ADDRESS, encodeFunctionData({ abi: IQORE_PQC_ABI, functionName: "pqcKeyStatus", args: [target] }));
  if (status instanceof Error || status === "0x") {
    failed = true;
    console.log(`pqcKeyStatus: ${status instanceof Error ? `reverted (${status.message.split("\n")[0]})` : "INACTIVE (empty return data)"}`);
  } else {
    const [registered, algorithmId, pubkey, possessionProven] = decodeFunctionResult({ abi: IQORE_PQC_ABI, functionName: "pqcKeyStatus", data: status });
    console.log(`pqcKeyStatus(${target}): registered=${registered} algorithmId=${algorithmId} pubkeyBytes=${(pubkey.length - 2) / 2} possessionProven=${possessionProven}`);
  }

  const probe = encodeFunctionData({
    abi: IQORE_PQC_ABI,
    functionName: "pqcVerify",
    args: [toHex(new Uint8Array(ML_DSA_87_PUBLIC_KEY_LENGTH)), toHex(new Uint8Array(ML_DSA_87_SIGNATURE_LENGTH)), stringToHex("receipts-v1|probe")],
  });
  const verify = await call(PQC_VERIFY_ADDRESS, probe);
  if (verify instanceof Error || verify === "0x") {
    failed = true;
    console.log(`pqcVerify: ${verify instanceof Error ? `reverted (${verify.message.split("\n")[0]})` : "INACTIVE (empty return data)"}`);
  } else {
    console.log(`pqcVerify(invalid signature): ${decodeFunctionResult({ abi: IQORE_PQC_ABI, functionName: "pqcVerify", data: verify })}`);
  }
  if (failed) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
