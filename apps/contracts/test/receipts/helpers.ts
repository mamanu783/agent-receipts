import { network } from "hardhat";
import { concat, keccak256, pad, stringToHex, toHex, type Address, type Hex } from "viem";
import { createSigner, installPqcDoubles } from "../pqcKit.js";

export const CHAIN = "qorechain-diana";
export const CARD = stringToHex("QoreSeal recipient card v1 (test)");
export const seed = (byte: number) => new Uint8Array(32).fill(byte);
export const itemsOf = (label: string) => keccak256(stringToHex(`items ${label}`));
export const sealedOf = (label: string) => stringToHex(`sealed bundle ${label}`);
export const bundleOf = (label: string) => keccak256(stringToHex(`bundle ${label}`));
export const MANDATE = keccak256(stringToHex("mandate"));
export const PAYMENT = keccak256(stringToHex("payment"));

/** An order id the agent may use: the agent's address followed by 12 bytes. */
export const orderIdFor = (agent: Address, n: number): Hex => concat([agent, pad(toHex(n), { size: 12 })]);

/** The text of an approval: fields joined with `|`, addresses and 32-byte values in lowercase hex, numbers in decimal. */
export function approvalText(app: string, action: string, fields: readonly (string | bigint)[]): string {
  const text = [app, action, "9800", ...fields.map((f) => (typeof f === "bigint" ? f.toString(10) : /^0x[0-9a-fA-F]{40}$|^0x[0-9a-fA-F]{64}$/.test(f) ? f.toLowerCase() : f))].join("|");
  if (new TextEncoder().encode(text).length > 4096 || text.startsWith("qorechain-")) throw new Error("not a text QoreX signs");
  return text;
}

/** The signed texts, built in TypeScript exactly as the web app builds them. */
export const texts = {
  shop: (registry: Address, shop: Address, nonce: bigint, deadline: bigint) =>
    approvalText("receipts-v1", "shop", [registry, shop, nonce, deadline]),
  confirm: (registry: Address, shop: Address, orderId: Hex, amount: bigint, items: Hex, nonce: bigint, deadline: bigint) =>
    approvalText("receipts-v1", "confirm", [registry, shop, orderId, amount, items, nonce, deadline]),
  mandate: (registry: Address, shopper: Address, agent: Address, max: bigint, category: string, shops: Hex, expiry: bigint, nonce: bigint) =>
    approvalText("receipts-v1", "mandate", [registry, shopper, agent, max, category, shops, expiry, nonce]),
};

/** A registry with a shop, an agent, a shopper and a payment provider, all with mocked PQC keys. */
export async function setup() {
  const { viem, provider } = await network.create();
  await installPqcDoubles(provider);
  const [deployer, shop, agent, shopper, provider3, outsider, otherAgent] = await viem.getWalletClients();
  const publicClient = await viem.getPublicClient();
  const keyFor = (wallet: typeof shop, byte: number) =>
    createSigner({ writer: deployer, account: wallet.account.address, seed: seed(byte) });
  const shopKey = await keyFor(shop, 1);
  const registry = await viem.deployContract("ReceiptRegistry");
  const at = registry.address;
  const deadline = async (seconds = 1800) => (await publicClient.getBlock()).timestamp + BigInt(seconds);

  const registerShop = async (nonce = 1n, who = shop, key = shopKey) => {
    const dl = await deadline();
    const sig = await key.sign(CHAIN, texts.shop(at, who.account.address, nonce, dl));
    return registry.write.registerShop([who.account.address, nonce, dl, sig.signatureHex], { account: who.account });
  };
  const publishCard = (who: typeof shop) => registry.write.publishCard([CARD], { account: who.account });
  const placeOrder = (n = 1, amount = 800_000n, who = agent) =>
    registry.write.placeOrder(
      [orderIdFor(who.account.address, n), shop.account.address, itemsOf(`order ${n}`), amount, PAYMENT],
      { account: who.account },
    );
  const confirm = async (n = 1, nonce = 100n, amount = 800_000n, items = itemsOf(`order ${n}`), key = shopKey) => {
    const id = orderIdFor(agent.account.address, n);
    const dl = await deadline();
    const sig = await key.sign(CHAIN, texts.confirm(at, shop.account.address, id, amount, items, nonce, dl));
    return registry.write.confirmOrder([id, amount, items, nonce, dl, sig.signatureHex], { account: shop.account });
  };
  const anchorArgs = (n = 1, label = `bundle ${n}`, parties?: Address[]) =>
    [
      orderIdFor(agent.account.address, n),
      bundleOf(label),
      parties ?? [shopper.account.address, shop.account.address, provider3.account.address],
      MANDATE,
      PAYMENT,
      sealedOf(label),
    ] as const;
  const publishAllCards = async () => {
    for (const w of [shopper, shop, provider3]) await publishCard(w);
  };
  /** Shop registered, order 1 placed and confirmed, three cards published. */
  const confirmedOrder = async (n = 1) => {
    if ((await registry.read.shopKeyHash([shop.account.address])) === `0x${"0".repeat(64)}`) await registerShop();
    await placeOrder(n);
    await confirm(n, 100n + BigInt(n));
  };
  return {
    viem, provider, publicClient, registry, at, deployer, shop, shopKey, agent, shopper, provider3, outsider, otherAgent,
    deadline, registerShop, publishCard, placeOrder, confirm, anchorArgs, publishAllCards, confirmedOrder, keyFor,
  };
}
