import { isQoreSealError, type RecipientCard } from "@qorechain/qoreseal";
import { parseAddress } from "@qorechain/qoresign";
import { bytesToString, encodeFunctionData, hexToBytes, keccak256, stringToBytes, bytesToHex, parseAbi, type Address, type Hex } from "viem";

/** The registry's card functions and event. */
export const CARDS_ABI = parseAbi([
  "function publishCard(bytes card)",
  "function cardHash(address account) view returns (bytes32)",
  "function cardBlock(address account) view returns (uint64)",
  "event CardPublished(address indexed account, bytes card)",
]);

/** The registry refuses a card over this size. */
export const MAX_CARD_BYTES = 16_384;
const ZERO_HASH = `0x${"0".repeat(64)}`;

/** Why a card could not be used: it is not published, or what is published does not match. */
export class CardError extends Error {
  constructor(readonly reason: "not-published" | "hash-mismatch" | "other-account" | "not-a-card", message: string) {
    super(message);
    this.name = "CardError";
  }
}

/** The bytes published on chain for a card: its JSON, UTF-8 encoded. */
export const cardBytes = (card: RecipientCard): Uint8Array => stringToBytes(JSON.stringify(card));

/** Call data for `publishCard(cardBytes(card))`. */
export const publishCardData = (card: RecipientCard): Hex => encodeFunctionData({ abi: CARDS_ABI, functionName: "publishCard", args: [bytesToHex(cardBytes(card))] });

/** Reads a card from bytes, refusing anything that is not the shape of a card. The signature is checked when sealing. */
export function cardFromBytes(bytes: Uint8Array): RecipientCard {
  if (bytes.length === 0 || bytes.length > MAX_CARD_BYTES) throw new CardError("not-a-card", "That is not a recipient card.");
  let value: unknown;
  try {
    value = JSON.parse(bytesToString(bytes));
  } catch {
    throw new CardError("not-a-card", "That is not a recipient card.");
  }
  const c = value as Partial<RecipientCard> | null;
  if (!c || typeof c !== "object" || c.version !== 1 || typeof c.address !== "string" || typeof c.chainId !== "string" || !c.signature) {
    throw new CardError("not-a-card", "That is not a recipient card.");
  }
  return c as RecipientCard;
}

/** What `findCard` needs from a viem public client. */
export interface CardClient {
  readContract(args: { address: Address; abi: typeof CARDS_ABI; functionName: "cardHash" | "cardBlock"; args: readonly [Address] }): Promise<Hex | bigint>;
  getContractEvents(args: { address: Address; abi: typeof CARDS_ABI; eventName: "CardPublished"; args: { account: Address }; fromBlock: bigint; toBlock: bigint }): Promise<readonly { args: { card?: Hex } }[]>;
}

/**
 * The account's current card. The registry records the block of the newest `CardPublished` event, so the event is
 * read from that one block (no scan that could miss it), and its bytes must hash to what the registry stores.
 * `toBlock` lets a caller that just published read the block of its own receipt.
 */
export async function findCard(client: CardClient, registry: Address, account: string): Promise<{ card: RecipientCard; block: bigint }> {
  const who = parseAddress(account);
  const stored = (await client.readContract({ address: registry, abi: CARDS_ABI, functionName: "cardHash", args: [who.hex as Address] })) as Hex;
  const block = (await client.readContract({ address: registry, abi: CARDS_ABI, functionName: "cardBlock", args: [who.hex as Address] })) as bigint;
  if (stored.toLowerCase() === ZERO_HASH || block === 0n) throw new CardError("not-published", `${who.bech32} has not published a card.`);
  const events = await client.getContractEvents({ address: registry, abi: CARDS_ABI, eventName: "CardPublished", args: { account: who.hex as Address }, fromBlock: block, toBlock: block });
  const bytes = events.map((e) => e.args.card).filter((c): c is Hex => c !== undefined).map((c) => hexToBytes(c)).filter((b) => keccak256(b) === stored.toLowerCase()).at(-1);
  if (!bytes) throw new CardError("hash-mismatch", `The card of ${who.bech32} was not found in the block the registry names, or does not match its stored hash.`);
  const card = cardFromBytes(bytes);
  if (card.address !== who.bech32) throw new CardError("other-account", `The card published by ${who.bech32} is for ${card.address}.`);
  return { card, block };
}

/** A card problem the chain answered about, as opposed to a node that did not answer. */
export const isCardProblem = (error: unknown): error is CardError => error instanceof CardError || isQoreSealError(error, "CARD_INVALID");
