import { QoreSealError, type RecipientCard } from "@qorechain/qoreseal";
import { sealToAddresses } from "@qorechain/qoreseal/network";

/** `<app>/v<n>`: the purpose is sealed in, so an envelope made for one app cannot be opened as another's. */
const PURPOSE = /^[A-Za-z0-9._:-]{1,120}\/v[1-9][0-9]{0,3}$/;

export interface SealInput {
  rest: string;
  chainId: string;
  purpose: string;
  recipients: readonly { address: string; card: RecipientCard }[];
  plaintext: Uint8Array;
  /** The largest plaintext this app seals, in bytes. */
  maxBytes: number;
}

/**
 * Seals `plaintext` to each recipient in hybrid mode (ML-KEM-1024 + X25519). QoreSeal reads each recipient's keys
 * from the chain and refuses a card that does not match them. The size limit is checked before any sealing work.
 */
export async function sealToParties(input: SealInput): Promise<Uint8Array> {
  if (!PURPOSE.test(input.purpose)) throw new QoreSealError("INVALID_ARGUMENT", `The purpose must look like "<app>/v1"; got ${JSON.stringify(input.purpose)}.`);
  if (!Number.isSafeInteger(input.maxBytes) || input.maxBytes <= 0) throw new QoreSealError("INVALID_ARGUMENT", "maxBytes must be a whole number of bytes above zero.");
  if (input.plaintext.length > input.maxBytes) throw new QoreSealError("INVALID_ARGUMENT", `The receipt is ${input.plaintext.length} bytes; the limit is ${input.maxBytes} bytes.`);
  if (input.recipients.length === 0) throw new QoreSealError("INVALID_ARGUMENT", "Choose at least one recipient.");
  return sealToAddresses({ rest: input.rest, chainId: input.chainId, purpose: input.purpose, mode: "hybrid", plaintext: input.plaintext, recipients: input.recipients.map((r) => ({ address: r.address, card: r.card })) });
}
