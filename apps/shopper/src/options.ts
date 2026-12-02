export interface BuyOptions {
  mandate: string;
  cart: string;
  /** Skip the mandate's maximum check (the demo's second order). The skip is logged in the receipt. */
  exceed: boolean;
  /** How long to wait for the shop's confirmation, in seconds. */
  waitSeconds: number;
  /** Continue a saved run instead of paying again. */
  resume?: string;
}

const VALUE_FLAGS = new Set(["--mandate", "--cart", "--wait", "--resume"]);

/** Reads the `buy` options. Anything unknown, repeated or without a value is refused in plain words. */
export function parseBuyOptions(args: readonly string[]): BuyOptions {
  const values = new Map<string, string>();
  let exceed = false;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === "--exceed") {
      if (exceed) throw new Error("The option --exceed was given twice.");
      exceed = true;
      continue;
    }
    if (!VALUE_FLAGS.has(flag)) throw new Error(`I don't know the option "${flag}".`);
    const value = args[++i];
    if (value === undefined || value.startsWith("--")) throw new Error(`The option ${flag} needs a value.`);
    if (values.has(flag)) throw new Error(`The option ${flag} was given twice.`);
    values.set(flag, value);
  }
  const mandate = values.get("--mandate");
  const cart = values.get("--cart");
  if (!mandate || !cart) throw new Error("Both --mandate <file> and --cart <file> are required.");
  const waitSeconds = values.has("--wait") ? Number(values.get("--wait")) : 900;
  if (!Number.isInteger(waitSeconds) || waitSeconds < 0 || waitSeconds > 86_400) throw new Error("--wait must be a whole number of seconds up to 86400.");
  return { mandate, cart, exceed, waitSeconds, resume: values.get("--resume") };
}
