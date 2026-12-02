import { buy } from "./buy.js";
import { parseBuyOptions } from "./options.js";

const USAGE = `Usage: pnpm --filter shopper start buy --mandate <file> --cart <file> [--exceed] [--wait <seconds>] [--resume <orderId>]

  --exceed   Skip the mandate's maximum (for the demo's second order). It is written in the receipt.
  --wait     Seconds to wait for the shop's confirmation (default 900).
  --resume   Continue a saved run without paying again.
`;

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "buy") return buy(parseBuyOptions(rest));
  process.stderr.write(USAGE);
  if (command !== undefined) process.exitCode = 1;
}

main().catch((error: unknown) => {
  // Only the message is shown: a stack trace could carry a path or a value from the account.
  console.error(error instanceof Error ? error.message : "Something went wrong.");
  process.exitCode = 1;
});
