import { BaseError, ContractFunctionRevertedError } from "viem";

/** What a person reads when the registry refuses a call. */
const MESSAGES: Record<string, string> = {
  NotShop: "Only the shop can do that.",
  ShopNotRegistered: "This shop isn't registered, so it can't confirm orders.",
  KeyChanged: "The shop's signing key changed since it registered. It needs to register again.",
  BadOrderId: "That order id doesn't belong to this agent.",
  OrderExists: "That order id was already used.",
  UnknownOrder: "That order doesn't exist.",
  Mismatch: "The order's details don't match what was recorded.",
  AlreadyConfirmed: "This order was already confirmed.",
  NotConfirmed: "The shop hasn't confirmed this order yet.",
  NotOrderParty: "Only the order's agent or shop can anchor its receipt.",
  NoCard: "The payment provider hasn't published an encryption card yet.",
  CardTooLarge: "That card is too large to publish.",
  BadParties: "The receipt needs between one and eight different parties.",
  BadBundle: "The sealed receipt is empty or too large.",
  AnchorExists: "This receipt was already anchored.",
  NonceUsed: "That approval was already used.",
  Expired: "That approval has expired. Sign again.",
  DeadlineTooFar: "That approval is valid for too long.",
  PrecompileInactive: "The testnet's signature check isn't switched on, so nothing was changed.",
  PrecompileCallFailed: "The testnet's signature check failed, so nothing was changed.",
  BadSignature: "That signature doesn't match what was approved.",
  KeyNotRegistered: "This account has no registered signing key yet. Send any transaction from QoreX first.",
  PossessionNotProven: "This account's signing key has no proof of ownership yet.",
};

/** A refusal in plain English. Only a sentence written here, or a message already written for people, is shown. */
export function explain(error: unknown): string {
  if (error instanceof BaseError) {
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError && reverted.data?.errorName) {
      return MESSAGES[reverted.data.errorName] ?? "The receipts contract refused this.";
    }
    if (/User rejected|rejected the request|denied/i.test(error.shortMessage)) return "You declined in QoreX, so nothing was sent.";
    return "The testnet didn't accept this. Try again in a moment.";
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}
