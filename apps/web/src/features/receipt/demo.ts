import type { Hex } from "viem";

/** The two receipts the demo run anchored on testnet (also listed in the README). */
export const DEMO_RECEIPTS: readonly { hash: Hex; amount: bigint; label: string }[] = [
  { hash: "0x2d5ac505107357ea4ba4e42265eeba5cedcc63b611409bc572f606dbc1034eb4", amount: 800_000n, label: "0.8 QOR order within a 1 QOR mandate" },
  { hash: "0xe62ed025580ac78cfbbc0dcff4eaf47a823322e6d96ee9a64530fb549d5fd2c1", amount: 1_300_000n, label: "1.3 QOR order that exceeded it" },
];

/** The mandate maximum of the two demo receipts. It is sealed on chain; this number comes from the README. */
export const DEMO_MANDATE_MAX = 1_000_000n;

/** The demo accounts (script accounts with test money), from the README's table. */
const DEMO_ACCOUNTS: Record<string, string> = {
  "0x2c4bb95e77abf9672bb94e406cdccade68f8e35b": "Shopper",
  "0x41db71e7efa4ad43b4328df7d544106a9ec002ea": "Shop",
  "0x2887c3644a6b433dbfd86ab74d4e083b9ffb1ce3": "Payment provider",
  "0x703275c6b27d08a9f10f84516c4cd9ae786b84c8": "Shopping agent",
};

/** The role of a demo account, or "Party N" for any other address. */
export function roleOf(address: string, index: number): string {
  return DEMO_ACCOUNTS[address.toLowerCase()] ?? `Party ${index + 1}`;
}

/** A receipt is demo data when any of its parties is one of the demo accounts. */
export function isDemo(addresses: readonly string[]): boolean {
  return addresses.some((a) => a.toLowerCase() in DEMO_ACCOUNTS);
}
