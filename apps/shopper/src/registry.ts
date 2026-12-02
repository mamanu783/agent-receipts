import type { UnifiedAccount } from "@qorechain/sdk";
import { createPublicClient, createWalletClient, defineChain, http, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { REGISTRY_ABI, REGISTRY_ADDRESS, REGISTRY_DEPLOY_BLOCK } from "../../web/src/chain/generated/contracts.js";
import { EVM_CHAIN_ID, EVM_RPC, WEI_PER_UQOR } from "./network.js";

export { REGISTRY_ABI, REGISTRY_DEPLOY_BLOCK };

export const chain = defineChain({
  id: EVM_CHAIN_ID,
  name: "QoreChain testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [EVM_RPC] } },
});

export const publicClient = createPublicClient({ chain, transport: http(EVM_RPC) });

/** The deployed registry, or a plain refusal when the app has not been deployed yet. */
export function registryAddress(): Address {
  if (!REGISTRY_ADDRESS) throw new Error("The receipts contract isn't deployed yet.");
  return REGISTRY_ADDRESS;
}

/** A wallet that signs EVM transactions with the agent's own key. */
export function walletFor(account: UnifiedAccount) {
  return createWalletClient({ chain, transport: http(EVM_RPC), account: privateKeyToAccount(account.privateKey as Hex) });
}

/** The most an EVM transaction can cost in uqor (the window counts gas times the fee cap). */
export const costInUqor = (gas: bigint, maxFeePerGas: bigint): bigint => (gas * maxFeePerGas + WEI_PER_UQOR - 1n) / WEI_PER_UQOR;
