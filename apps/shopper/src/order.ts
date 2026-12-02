import { bytesToHex, concat, type Address, type Hex } from "viem";
import { randomBytes } from "node:crypto";
import { explainRevert } from "./refusals.js";
import { REGISTRY_ABI, costInUqor, publicClient, registryAddress, walletFor } from "./registry.js";
import type { UnifiedAccount } from "@qorechain/sdk";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The agent's address followed by 12 random bytes: nobody else can use an id that starts with it. */
export function newOrderId(agent: Address): Hex {
  return concat([agent, bytesToHex(randomBytes(12))]).toLowerCase() as Hex;
}

export const memoFor = (orderId: Hex): string => `receipts:${orderId}`;

export interface OrderArgs {
  orderId: Hex;
  shop: Address;
  itemsHash: Hex;
  amount: bigint;
  paymentTx: Hex;
}

const argsOf = (o: OrderArgs) => [o.orderId, o.shop, o.itemsHash, o.amount, o.paymentTx] as const;

/** Asks the chain whether the order would be accepted, so a refusal is explained before any money moves. */
export async function checkOrder(agent: Address, order: OrderArgs): Promise<void> {
  try {
    await publicClient.simulateContract({ address: registryAddress(), abi: REGISTRY_ABI, functionName: "placeOrder", args: argsOf(order), account: agent });
  } catch (error) {
    throw new Error(explainRevert(error));
  }
}

/** Gas and fee cap for the order, with what the window must allow for it. */
export async function orderCost(agent: Address, order: OrderArgs): Promise<{ gas: bigint; maxFeePerGas: bigint; uqor: bigint }> {
  const estimate = await publicClient.estimateContractGas({ address: registryAddress(), abi: REGISTRY_ABI, functionName: "placeOrder", args: argsOf(order), account: agent });
  const gas = (estimate * 115n) / 100n;
  const maxFeePerGas = (await publicClient.getGasPrice()) * 2n;
  return { gas, maxFeePerGas, uqor: costInUqor(gas, maxFeePerGas) };
}

/** Sends `placeOrder` from the agent's own account (inside its own window) and returns the block it landed in. */
export async function placeOrder(account: UnifiedAccount, order: OrderArgs, cost: { gas: bigint; maxFeePerGas: bigint }): Promise<{ txHash: Hex; block: bigint }> {
  const wallet = walletFor(account);
  let txHash: Hex;
  try {
    txHash = await wallet.writeContract({ address: registryAddress(), abi: REGISTRY_ABI, functionName: "placeOrder", args: argsOf(order), gas: cost.gas, maxFeePerGas: cost.maxFeePerGas });
  } catch (error) {
    throw new Error(explainRevert(error));
  }
  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error("The registry refused the order.");
  return { txHash, block: receipt.blockNumber };
}

/** Waits for the shop's confirmation. A node that does not answer is not a "no": it is retried, then reported. */
export async function waitConfirmed(orderId: Hex, timeoutSeconds: number, log: (line: string) => void): Promise<boolean> {
  const stop = Date.now() + timeoutSeconds * 1000;
  let reads = 0;
  for (;;) {
    try {
      const order = await publicClient.readContract({ address: registryAddress(), abi: REGISTRY_ABI, functionName: "orders", args: [orderId] });
      reads++;
      if (order[2]) return true;
    } catch {
      log("The testnet didn't answer; trying again.");
    }
    if (Date.now() >= stop) {
      if (reads === 0) throw new Error("The testnet isn't answering, so the shop's confirmation couldn't be checked. Try again in a moment.");
      return false;
    }
    await sleep(4000);
  }
}
