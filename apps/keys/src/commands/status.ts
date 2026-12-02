import { fetchKemKey } from "@qorechain/qoreseal/network";
import { fetchPqKeyStatus } from "@qorechain/qoresign/network";
import { parseAddress } from "@qorechain/qoresign";
import { findCard, isCardProblem } from "../cards.js";
import { createPublicClient, http } from "viem";
import { EVM_RPC, REST, readRegistryLocation } from "../network.js";
import type { Options } from "../options.js";

/** Shows an account's registered keys and whether its card is published and matches them. */
export async function status(options: Options): Promise<void> {
  const account = parseAddress(options.address);
  const net = { rest: REST, address: account.bech32 };
  const pq = await fetchPqKeyStatus(net);
  const kem = await fetchKemKey(net);
  console.log(`Account: ${account.bech32} (${account.hex})`);
  console.log(`Signing key (ML-DSA-87):    ${pq.registered ? `registered, ownership proven: ${pq.possessionProven}` : "not registered"}`);
  console.log(`Encryption key (ML-KEM-1024): ${kem.registered ? `registered at height ${kem.registeredHeight}` : "not registered"}`);

  const registry = readRegistryLocation();
  const publicClient = createPublicClient({ transport: http(EVM_RPC) });
  try {
    const found = await findCard(publicClient as never, registry.address, account.bech32);
    console.log(`Card: published in block ${found.block}`);
  } catch (error) {
    // Only a card the chain answered about is "not usable"; an unreachable node is "could not check".
    console.log(isCardProblem(error) ? `Card: not usable (${error.message})` : "Card: could not be checked because the testnet did not answer. Try again.");
    process.exitCode = 1;
  }
}
