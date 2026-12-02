/**
 * Writes the registry's ABI and, once deployed, its testnet address and deployment block into
 * apps/web/src/chain/generated/contracts.ts. This script is the only writer of that folder.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ARTIFACT = resolve(root, "artifacts/contracts/receipts/ReceiptRegistry.sol/ReceiptRegistry.json");
const DEPLOYMENT = resolve(root, "ignition/deployments/chain-9800");
const OUTPUT = resolve(root, "../web/src/chain/generated/contracts.ts");
const FUTURE = "Receipts#ReceiptRegistry";

const { abi } = JSON.parse(readFileSync(ARTIFACT, "utf8")) as { abi: unknown[] };

let address: string | undefined;
let deployBlock: number | undefined;
if (existsSync(resolve(DEPLOYMENT, "deployed_addresses.json"))) {
  address = (JSON.parse(readFileSync(resolve(DEPLOYMENT, "deployed_addresses.json"), "utf8")) as Record<string, string>)[FUTURE];
  for (const line of readFileSync(resolve(DEPLOYMENT, "journal.jsonl"), "utf8").split("\n")) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line) as { type?: string; futureId?: string; receipt?: { blockNumber: number } };
    if (entry.type === "TRANSACTION_CONFIRM" && entry.futureId === FUTURE && entry.receipt) deployBlock = entry.receipt.blockNumber;
  }
}

const output = [
  "// Written by apps/contracts/scripts/exportAbi.ts. Do not edit by hand.",
  "export const REGISTRY_CHAIN_ID = 9800 as const;",
  `export const REGISTRY_ADDRESS: \`0x\${string}\` | undefined = ${address ? `"${address}"` : "undefined"};`,
  `export const REGISTRY_DEPLOY_BLOCK = ${deployBlock ?? 0}n;`,
  `export const REGISTRY_ABI = ${JSON.stringify(abi, null, 2)} as const;`,
  "",
].join("\n");

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, output);
console.log(`Wrote ${OUTPUT}: ${abi.length} ABI items, address ${address ?? "(not deployed yet)"}, block ${deployBlock ?? "-"}`);
