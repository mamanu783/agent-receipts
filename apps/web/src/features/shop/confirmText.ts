import { approvalText } from "../../chain/texts";
import type { Address, Hex } from "viem";
import { APP } from "../mandate/mandateText";

/** The text the shop signs to register: names the app, the chain, this contract, the shop, a nonce and a deadline. */
export function shopText(registry: Address, shop: Address, nonce: bigint, deadline: bigint): string {
  return approvalText(APP, "shop", [registry, shop, nonce, deadline]);
}

/** The text the shop signs to confirm one order. */
export function confirmText(registry: Address, shop: Address, orderId: Hex, amount: bigint, itemsHash: Hex, nonce: bigint, deadline: bigint): string {
  return approvalText(APP, "confirm", [registry, shop, orderId, amount, itemsHash, nonce, deadline]);
}
