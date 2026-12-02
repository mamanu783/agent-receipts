import { messagePqSignBytes, parseAddress, pqVerify, toBase64 } from "@qorechain/qoresign";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { decodeFunctionData, keccak256, type Address, type Hex } from "viem";
import { CHAIN_ID, REST } from "./network.js";
import { approvalText } from "./texts.js";
import { REGISTRY_ABI, publicClient, registryAddress } from "./registry.js";

/** The widest `eth_getLogs` range the public testnet RPCs accept. */
const LOG_RANGE = 10_000n;

export interface Confirmation {
  /** The text the shop signed. */
  text: string;
  /** The shop's ML-DSA-87 signature, base64. */
  signature: string;
  /** The `confirmOrder` transaction. */
  txHash: Hex;
}

/** The `confirmOrder` transaction of an order, searching from the block the order was placed in. */
async function findConfirmTx(orderId: Hex, fromBlock: bigint): Promise<Hex> {
  const latest = await publicClient.getBlockNumber();
  for (let from = fromBlock; from <= latest; from += LOG_RANGE) {
    const to = from + LOG_RANGE - 1n < latest ? from + LOG_RANGE - 1n : latest;
    const logs = await publicClient.getContractEvents({ address: registryAddress(), abi: REGISTRY_ABI, eventName: "OrderConfirmed", args: { orderId }, fromBlock: from, toBlock: to });
    if (logs[0]?.transactionHash) return logs[0].transactionHash;
  }
  throw new Error("The shop's confirmation could not be found on chain.");
}

/**
 * Reads the shop's confirmation from the chain and checks it again here: the transaction is the shop's
 * `confirmOrder` for this order, its text is the one the contract builds, and its ML-DSA-87 signature verifies
 * under the key the shop pinned. Only the signature the contract accepted ends up in the receipt.
 */
export async function readConfirmation(orderId: Hex, placedBlock: bigint, shop: Address): Promise<Confirmation> {
  const txHash = await findConfirmTx(orderId, placedBlock);
  const tx = await publicClient.getTransaction({ hash: txHash });
  const call = decodeFunctionData({ abi: REGISTRY_ABI, data: tx.input });
  if (call.functionName !== "confirmOrder" || tx.to?.toLowerCase() !== registryAddress().toLowerCase()) {
    throw new Error("The shop's confirmation was not sent straight to the receipts contract.");
  }
  const [id, amount, itemsHash, nonce, deadline, signature] = call.args as readonly [Hex, bigint, Hex, bigint, bigint, Hex];
  if (id !== orderId || tx.from.toLowerCase() !== shop.toLowerCase()) throw new Error("The shop's confirmation is for another order or another account.");

  const text = approvalText("receipts-v1", "confirm", [registryAddress(), shop, id, amount, itemsHash, nonce, deadline]);
  const onChain = await publicClient.readContract({ address: registryAddress(), abi: REGISTRY_ABI, functionName: "confirmText", args: [shop, id, amount, itemsHash, nonce, deadline] });
  if (text !== onChain) throw new Error("The confirmation text built here differs from the one the contract builds.");

  const key = await fetchPqKeyStatus({ rest: REST, address: parseAddress(shop).bech32 });
  const pinned = await publicClient.readContract({ address: registryAddress(), abi: REGISTRY_ABI, functionName: "shopKeyHash", args: [shop] });
  if (!key.registered || !key.publicKey || !key.possessionProven || keccak256(`0x${Buffer.from(key.publicKey).toString("hex")}`) !== pinned) {
    throw new Error("The shop's signing key is not the one it registered with.");
  }
  const bytes = Uint8Array.from(Buffer.from(signature.slice(2), "hex"));
  if (!pqVerify(key.publicKey, messagePqSignBytes(CHAIN_ID, text), bytes)) throw new Error("The shop's confirmation signature does not verify.");
  return { text, signature: toBase64(bytes), txHash };
}
