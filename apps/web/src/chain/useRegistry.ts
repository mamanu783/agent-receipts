import { usePublicClient } from "wagmi";
import type { Address } from "viem";
import { REGISTRY_ADDRESS, REGISTRY_DEPLOY_BLOCK } from "./generated/contracts";
import { EVM_CHAIN_ID } from "./rest";

/** The deployed registry and a read client for it, or `undefined` for the registry before it is deployed. */
export function useRegistry(): { registry: Address | undefined; deployBlock: bigint; client: ReturnType<typeof usePublicClient> } {
  const client = usePublicClient({ chainId: EVM_CHAIN_ID });
  return { registry: REGISTRY_ADDRESS, deployBlock: REGISTRY_DEPLOY_BLOCK, client };
}
