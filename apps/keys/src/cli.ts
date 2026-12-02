import { publish } from "./commands/publish.js";
import { register } from "./commands/register.js";
import { status } from "./commands/status.js";
import { parseOptions } from "./options.js";

const USAGE = `Usage: pnpm --filter keys start <command> [options]

Commands:
  register --address <qor1…> --out <folder> [--index <n>]
      Register your encryption key, and write your card and key file into <folder>.
      You type your recovery phrase when asked; it is never shown or saved.
  status --address <qor1…>
      Show your registered keys and whether your card is published.
  publish --address <qor1…> --card <file> [--index <n>]
      Publish your card from this machine (for a party without QoreX).
`;

async function main(): Promise<void> {
  const [command, ...rest] = process.argv.slice(2);
  if (command === "register") return register(parseOptions(rest, ["address", "out"]));
  if (command === "status") return status(parseOptions(rest, ["address"]));
  if (command === "publish") return publish(parseOptions(rest, ["address", "card"]));
  process.stderr.write(USAGE);
  if (command !== undefined) process.exitCode = 1;
}

main().catch((error: unknown) => {
  // Only the message is shown: a stack trace could carry a path or a value from the account.
  console.error(error instanceof Error ? error.message : "Something went wrong.");
  process.exitCode = 1;
});
