const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const BYTES32 = /^0x[0-9a-fA-F]{64}$/;
/** QoreX signs 1 to 4,096 bytes and never a text that starts with another QoreChain signing domain. */
const MAX_BYTES = 4096;

/**
 * The text of an approval, as the contract and QoreX see it: `<app>|<action>|9800|<fields…>`, fields joined with `|`,
 * addresses and 32-byte values in lowercase hex, numbers in decimal. The same bytes are written in Solidity
 * (`SignedText.sol`) and in the web app, and all three are held to `apps/contracts/test/vectors/texts.json`.
 */
export function approvalText(app: string, action: string, fields: readonly (string | bigint)[]): string {
  const parts = fields.map((f) => {
    if (typeof f === "bigint") {
      if (f < 0n) throw new Error("A number in a signed text cannot be negative.");
      return f.toString(10);
    }
    if (f.includes("|")) throw new Error("A field in a signed text cannot contain a separator.");
    return ADDRESS.test(f) || BYTES32.test(f) ? f.toLowerCase() : f;
  });
  const text = [app, action, "9800", ...parts].join("|");
  if (text.startsWith("qorechain-")) throw new Error("A signed text cannot start with another QoreChain signing domain.");
  if (new TextEncoder().encode(text).length > MAX_BYTES) throw new Error("A signed text can be at most 4,096 bytes.");
  return text;
}
