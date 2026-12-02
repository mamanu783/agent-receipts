import { parseAddress } from "@qorechain/qoresign";

export interface Options {
  /** Account index of the mnemonic (m/44'/60'/0'/0/<index>). */
  index: number;
  /** The `qor1` address of the account, as QoreX or another wallet shows it. */
  address: string;
  /** The folder files are written to. */
  out?: string;
  /** The card file to publish. */
  card?: string;
}

const FLAGS = new Set(["--index", "--address", "--out", "--card"]);

/** Reads `--flag value` pairs. Anything unknown, repeated or without a value is refused in plain words. */
export function parseOptions(args: readonly string[], required: readonly (keyof Options)[]): Options {
  const raw = new Map<string, string>();
  for (let i = 0; i < args.length; i += 2) {
    const flag = args[i];
    const value = args[i + 1];
    if (!FLAGS.has(flag)) throw new Error(`I don't know the option "${flag}".`);
    if (value === undefined || value.startsWith("--")) throw new Error(`The option ${flag} needs a value.`);
    if (raw.has(flag)) throw new Error(`The option ${flag} was given twice.`);
    raw.set(flag, value);
  }
  const index = raw.has("--index") ? Number(raw.get("--index")) : 0;
  if (!Number.isInteger(index) || index < 0 || index > 0x7fffffff) {
    throw new Error("--index must be a whole number from 0 to 2147483647.");
  }
  const address = raw.get("--address") ?? "";
  if (address !== "") {
    try {
      parseAddress(address);
    } catch {
      throw new Error("--address must be a QoreChain address (qor1… or 0x…).");
    }
  }
  const options: Options = { index, address, out: raw.get("--out"), card: raw.get("--card") };
  for (const name of required) {
    if (options[name] === undefined || options[name] === "") {
      throw new Error(`The option --${name} is required.`);
    }
  }
  return options;
}
