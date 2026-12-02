import { describe, expect, it } from "vitest";
import { bytesToHex, keccak256, stringToBytes, type Address, type Hex } from "viem";
import { CardError, MAX_CARD_BYTES, cardBytes, cardFromBytes, findCard, publishCardData, type CardClient } from "../src/chain/cards";

const REGISTRY = "0x00000000000000000000000000000000000000a1" as Address;
const ADDRESS = "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k";
const EVM = "0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B";
const card = (over: Record<string, unknown> = {}) => ({ version: 1, address: ADDRESS, chainId: "qorechain-diana", signature: { signatureType: "x" }, ...over }) as never;
const ZERO = `0x${"0".repeat(64)}` as Hex;

function client(opts: { stored?: Hex; block?: bigint; events?: Hex[] }): CardClient {
  return {
    async readContract({ functionName }) {
      return functionName === "cardHash" ? (opts.stored ?? ZERO) : (opts.block ?? 0n);
    },
    async getContractEvents() {
      return (opts.events ?? []).map((c) => ({ args: { card: c } }));
    },
  };
}
const published = (c: unknown) => bytesToHex(stringToBytes(JSON.stringify(c)));

describe("cards", () => {
  it("are published as their JSON bytes, and read back from bytes", () => {
    const c = card();
    expect(cardFromBytes(cardBytes(c))).toEqual(c);
    expect(publishCardData(c)).toMatch(/^0x[0-9a-f]+$/);
  });

  it("are refused when the bytes are not a card, or are empty or too large", () => {
    for (const bytes of [new Uint8Array(), new Uint8Array(MAX_CARD_BYTES + 1), stringToBytes("nope"), stringToBytes("{}"), stringToBytes('{"version":2}')]) {
      expect(() => cardFromBytes(bytes)).toThrow("That is not a recipient card.");
    }
  });
});

describe("findCard", () => {
  it("reads the card from the one block the registry names and checks it against the stored hash", async () => {
    const c = card();
    const found = await findCard(client({ stored: keccak256(cardBytes(c)), block: 99n, events: [published(c)] }), REGISTRY, EVM);
    expect(found).toEqual({ card: c, block: 99n });
  });

  it("says an account has not published when the registry has nothing for it", async () => {
    await expect(findCard(client({}), REGISTRY, ADDRESS)).rejects.toMatchObject({ reason: "not-published" });
  });

  it("refuses a card that does not hash to what the registry stores, even when it is the only one in the block", async () => {
    const c = card();
    await expect(findCard(client({ stored: keccak256("0x1234"), block: 5n, events: [published(c)] }), REGISTRY, ADDRESS)).rejects.toMatchObject({ reason: "hash-mismatch" });
    await expect(findCard(client({ stored: keccak256(cardBytes(c)), block: 5n, events: [] }), REGISTRY, ADDRESS)).rejects.toMatchObject({ reason: "hash-mismatch" });
  });

  it("takes the newest of several cards in the block that match, and ignores one that does not", async () => {
    const good = card();
    const other = card({ chainId: "qorechain-other" });
    const found = await findCard(client({ stored: keccak256(cardBytes(good)), block: 5n, events: [published(other), published(good)] }), REGISTRY, ADDRESS);
    expect(found.card).toEqual(good);
  });

  it("refuses a card that names another account", async () => {
    const c = card({ address: "qor1g8dhrel05jk58dpj3hma23qsd20vqqh28jj6fy" });
    await expect(findCard(client({ stored: keccak256(cardBytes(c)), block: 5n, events: [published(c)] }), REGISTRY, ADDRESS)).rejects.toMatchObject({ reason: "other-account" });
  });

  it("does not turn a node that fails into 'not published'", async () => {
    const down: CardClient = { async readContract() { throw new Error("fetch failed"); }, async getContractEvents() { return []; } };
    const error = await findCard(down, REGISTRY, ADDRESS).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(CardError);
  });
});
