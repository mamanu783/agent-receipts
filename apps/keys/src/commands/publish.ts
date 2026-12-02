import { deriveUnifiedAccount } from "@qorechain/sdk";
import { parseAddress } from "@qorechain/qoresign";
import { cardFromBytes, findCard, publishCardData } from "../cards.js";
import { ensureWindow } from "../window.js";
import { readFileSync, statSync } from "node:fs";
import { createPublicClient, createWalletClient, defineChain, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { promptMnemonic } from "../mnemonicPrompt.js";
import { CHAIN_ID, EVM_CHAIN_ID, EVM_RPC, REST, readRegistryLocation } from "../network.js";
import type { Options } from "../options.js";
import { accountSigner } from "../signer.js";

/** The registry refuses a card over this size. */
const MAX_CARD_BYTES = 16_384;
const chain = defineChain({
  id: EVM_CHAIN_ID,
  name: "QoreChain testnet",
  nativeCurrency: { name: "QOR", symbol: "QOR", decimals: 18 },
  rpcUrls: { default: { http: [EVM_RPC] } },
});
/** wei per uqor: the EVM side shows the native balance with 18 decimals. */
const WEI_PER_UQOR = 1_000_000_000_000n;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Publishes a card from a script, for a party that has no QoreX (such as a payment provider). It opens a
 * window that lists only the registry, sends `publishCard`, then reads the card back from the chain.
 */
export async function publish(options: Options): Promise<void> {
  const cardFile = options.card as string;
  if (statSync(cardFile).size > MAX_CARD_BYTES) throw new Error("That card file is too large to be a card.");
  const card = cardFromBytes(readFileSync(cardFile));
  const account = parseAddress(options.address);
  if (card.address !== account.bech32) throw new Error(`This card is for ${card.address}, not ${account.bech32}.`);
  if (card.chainId !== CHAIN_ID) throw new Error(`This card is for ${card.chainId}, not ${CHAIN_ID}.`);

  const mnemonic = await promptMnemonic();
  const unified = await deriveUnifiedAccount(mnemonic, options.index);
  if (unified.cosmos !== account.bech32) throw new Error(`The recovery phrase gives ${unified.cosmos} at index ${options.index}, not ${account.bech32}.`);

  const registry = readRegistryLocation();
  const publicClient = createPublicClient({ chain, transport: http(EVM_RPC) });
  const data = publishCardData(card);
  const gas = ((await publicClient.estimateGas({ account: unified.evm as Hex, to: registry.address, data })) * 115n) / 100n;
  const maxFeePerGas = (await publicClient.getGasPrice()) * 2n;
  const costUqor = (gas * maxFeePerGas + WEI_PER_UQOR - 1n) / WEI_PER_UQOR;

  const { renewed } = await ensureWindow({
    rest: REST,
    account: accountSigner(unified),
    targets: [registry.address],
    blocks: 600n,
    maxTxs: 3n,
    maxValueUqor: costUqor * 3n,
    thresholds: { minBlocks: 50n, minTxs: 1n, minValueUqor: costUqor },
  });
  if (renewed) console.log(`Opened a window for the registry (${renewed}).`);

  const wallet = createWalletClient({ chain, transport: http(EVM_RPC), account: privateKeyToAccount(unified.privateKey as Hex) });
  const hash = await wallet.sendTransaction({ to: registry.address, data, gas, maxFeePerGas });
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`The registry refused the card (transaction ${hash}).`);
  console.log(`Published in block ${receipt.blockNumber}: ${hash}`);

  // A node can still answer from the block before the receipt: read again for a few seconds.
  for (let attempt = 0; ; attempt++) {
    try {
      await findCard(publicClient as never, registry.address, account.bech32);
      console.log("The card reads back from the chain and matches its stored hash.");
      return;
    } catch (error) {
      if (attempt >= 3) throw error;
      await sleep(2500);
    }
  }
}
