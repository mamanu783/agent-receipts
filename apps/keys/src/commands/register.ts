import { resolve } from "node:path";
import { ensurePrivateDir, writeCardFile, writeKeyFile } from "../files.js";
import { registerKeys } from "../registerKeys.js";
import { keyFileName, keyFileText } from "../keyFile.js";
import { promptMnemonic } from "../mnemonicPrompt.js";
import type { Options } from "../options.js";

/**
 * Registers the account's encryption key on chain and writes its card and key file into `--out`.
 * The recovery phrase is asked for with a hidden prompt and never saved.
 */
export async function register(options: Options): Promise<void> {
  const out = resolve(options.out as string);
  const mnemonic = await promptMnemonic();
  const result = await registerKeys({ mnemonic, index: options.index, expectedAddress: options.address });
  ensurePrivateDir(out);
  const keyPath = writeKeyFile(out, keyFileName(result.address), keyFileText(result.keyFile));
  const cardPath = writeCardFile(out, `${JSON.stringify(result.card)}\n`);
  console.log(`Account:  ${result.address} (${result.evmAddress})`);
  console.log(`Signing key registered:    ${result.pqcTxHash ?? "already registered"}`);
  console.log(`Encryption key registered: ${result.kemTxHash ?? "already registered"}`);
  console.log(`Card (public):  ${cardPath}`);
  console.log(`Key file (private, keep it on this device): ${keyPath}`);
  console.log("Next: publish the card, then keep the key file safe. It opens receipts sealed to this account.");
}
