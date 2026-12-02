import { readFileSync } from "node:fs";
import type { Address } from "viem";

export const CHAIN_ID = "qorechain-diana";
export const EVM_CHAIN_ID = 9800;
export const REST = "https://api-testnet.qore.host";
export const RPC = "https://rpc-testnet.qore.host";
export const EVM_RPC = "https://evm-testnet.qore.host";

/** Where `exportAbi.ts` writes the registry's address and deployment block. */
const GENERATED = new URL("../../web/src/chain/generated/contracts.ts", import.meta.url);

export interface RegistryLocation {
  address: Address;
  deployBlock: bigint;
}

/** Reads the registry's address and deployment block from the one generated file, so there is no second copy. */
export function parseRegistryLocation(source: string): RegistryLocation {
  const address = /REGISTRY_ADDRESS[^=]*=\s*"(0x[0-9a-fA-F]{40})"/.exec(source)?.[1];
  const block = /REGISTRY_DEPLOY_BLOCK\s*=\s*(\d+)n/.exec(source)?.[1];
  if (!address) throw new Error("The registry isn't deployed yet: run the contracts' export:abi after the deploy.");
  return { address: address as Address, deployBlock: BigInt(block ?? "0") };
}

export function readRegistryLocation(file: URL = GENERATED): RegistryLocation {
  return parseRegistryLocation(readFileSync(file, "utf8"));
}
