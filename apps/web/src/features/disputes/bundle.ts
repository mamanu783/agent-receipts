export interface BundleEvidence {
  kind: "agent-receipt";
  version: 1;
  mandate: { text: string; signature: unknown; shopper: string; shops: string[] };
  cart: { shop: string; category: string; items: { name: string; quantity: number; unitPrice: string }[] };
  actions: { step: string; detail: string }[];
  confirmation: { text: string; signature: string; txHash: string };
  payment: { txHash: string; from: string; to: string; amount: string; memo: string };
  orderId: string;
}

/** The largest receipt the page reads (the contract caps the sealed bytes at 64 KiB). */
export const MAX_BUNDLE_BYTES = 96 * 1024;
const NOT_A_RECEIPT = "This isn't an Agent Receipts receipt.";
const isString = (v: unknown): v is string => typeof v === "string";
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Reads an opened receipt. The size is checked before parsing, and the shape strictly, so nothing odd gets further. */
export function parseBundle(bytes: Uint8Array): BundleEvidence {
  if (bytes.length > MAX_BUNDLE_BYTES) throw new Error(NOT_A_RECEIPT);
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new Error(NOT_A_RECEIPT);
  }
  if (!isObject(value) || value.kind !== "agent-receipt" || value.version !== 1) throw new Error(NOT_A_RECEIPT);
  const { mandate, cart, actions, confirmation, payment, orderId } = value as Record<string, unknown>;
  if (!isObject(mandate) || !isString(mandate.text) || !isString(mandate.shopper) || !Array.isArray(mandate.shops) || !mandate.shops.every(isString) || !isObject(mandate.signature)) throw new Error(NOT_A_RECEIPT);
  if (!isObject(cart) || !isString(cart.shop) || !isString(cart.category) || !Array.isArray(cart.items) || cart.items.length > 50) throw new Error(NOT_A_RECEIPT);
  for (const item of cart.items) {
    if (!isObject(item) || !isString(item.name) || !Number.isSafeInteger(item.quantity) || !isString(item.unitPrice) || !/^\d{1,30}$/.test(item.unitPrice)) throw new Error(NOT_A_RECEIPT);
  }
  if (!Array.isArray(actions) || actions.length > 100 || !actions.every((a) => isObject(a) && isString(a.step) && isString(a.detail))) throw new Error(NOT_A_RECEIPT);
  if (!isObject(confirmation) || !isString(confirmation.text) || !isString(confirmation.signature) || !isString(confirmation.txHash)) throw new Error(NOT_A_RECEIPT);
  if (!isObject(payment) || !["txHash", "from", "to", "amount", "memo"].every((k) => isString(payment[k]))) throw new Error(NOT_A_RECEIPT);
  if (!isString(orderId) || !/^0x[0-9a-f]{64}$/.test(orderId)) throw new Error(NOT_A_RECEIPT);
  return value as unknown as BundleEvidence;
}
