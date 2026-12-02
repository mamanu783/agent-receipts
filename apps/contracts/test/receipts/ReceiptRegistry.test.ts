import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { getAddress, keccak256, type Address, type Hex } from "viem";
import { CARD, CHAIN, MANDATE, PAYMENT, bundleOf, itemsOf, orderIdFor, sealedOf, setup, texts } from "./helpers.js";

const vectors = JSON.parse(readFileSync(new URL("../vectors/texts.json", import.meta.url), "utf8")) as {
  registry: Address;
  shopper: Address;
  shop: Address;
  agent: Address;
  shop_text: { nonce: string; deadline: string; text: string };
  confirm_text: { orderId: Hex; amount: string; itemsHash: Hex; nonce: string; deadline: string; text: string };
  mandate_text: { maxAmount: string; category: string; shopsHash: Hex; expiry: string; nonce: string; text: string };
};

const ZERO = `0x${"0".repeat(64)}`;

/** The same call arguments with one argument replaced, to build a call the contract must refuse. */
const replaceAt = <T extends readonly unknown[]>(args: T, index: number, value: unknown): T => args.map((a, i) => (i === index ? value : a)) as unknown as T;

describe("ReceiptRegistry texts", async () => {
  it("builds the shared vectors in TypeScript and in the contract", async () => {
    const { registry, at } = await setup();
    const { registry: r, shopper, shop, agent } = vectors;
    const s = vectors.shop_text, c = vectors.confirm_text, m = vectors.mandate_text;
    assert.equal(texts.shop(r, shop, BigInt(s.nonce), BigInt(s.deadline)), s.text);
    assert.equal(texts.confirm(r, shop, c.orderId, BigInt(c.amount), c.itemsHash, BigInt(c.nonce), BigInt(c.deadline)), c.text);
    assert.equal(
      texts.mandate(r, shopper, agent, BigInt(m.maxAmount), m.category, m.shopsHash, BigInt(m.expiry), BigInt(m.nonce)),
      m.text,
    );
    // The contract builds the same text for its own address.
    const local = (text: string) => text.replaceAll(r, at.toLowerCase());
    assert.equal(await registry.read.shopText([shop, BigInt(s.nonce), BigInt(s.deadline)]), local(s.text));
    assert.equal(
      await registry.read.confirmText([shop, c.orderId, BigInt(c.amount), c.itemsHash, BigInt(c.nonce), BigInt(c.deadline)]),
      local(c.text),
    );
    assert.equal(
      await registry.read.mandateText([shopper, agent, BigInt(m.maxAmount), m.category, m.shopsHash, BigInt(m.expiry), BigInt(m.nonce)]),
      local(m.text),
    );
  });

  it("names the chain, the contract, the signer, a nonce and a deadline in every text a contract checks", async () => {
    for (const text of [vectors.shop_text.text, vectors.confirm_text.text]) {
      const parts = text.split("|");
      assert.equal(parts[0], "receipts-v1");
      assert.equal(parts[2], "9800");
      assert.equal(parts[3], vectors.registry);
      assert.equal(parts[4], vectors.shop);
      assert.match(parts.at(-2) as string, /^\d+$/);
      assert.match(parts.at(-1) as string, /^\d+$/);
    }
  });
});

describe("ReceiptRegistry shops", async () => {
  it("pins the shop's possession-proven key and emits ShopRegistered", async () => {
    const { viem, registry, shop, shopKey, registerShop } = await setup();
    await viem.assertions.emitWithArgs(registerShop(), registry, "ShopRegistered", [getAddress(shop.account.address), shopKey.keyHash]);
    assert.equal(await registry.read.shopKeyHash([shop.account.address]), shopKey.keyHash);
  });

  it("refuses a registration sent by someone other than the shop", async () => {
    const { viem, registry, at, shop, shopKey, outsider, deadline } = await setup();
    const dl = await deadline();
    const sig = await shopKey.sign(CHAIN, texts.shop(at, shop.account.address, 1n, dl));
    await viem.assertions.revertWithCustomError(
      registry.write.registerShop([shop.account.address, 1n, dl, sig.signatureHex], { account: outsider.account }),
      registry,
      "NotShop",
    );
  });

  it("refuses a signature from a key other than the shop's registered key", async () => {
    const { registry, at, shop, outsider, deadline, keyFor } = await setup();
    const forger = await keyFor(outsider, 9);
    const dl = await deadline();
    const sig = await forger.sign(CHAIN, texts.shop(at, shop.account.address, 1n, dl));
    await assert.rejects(registry.write.registerShop([shop.account.address, 1n, dl, sig.signatureHex], { account: shop.account }), /BadSignature/);
  });

  it("refuses a text made for another deployment or another signer", async () => {
    const { registry, at, shop, shopKey, outsider, deadline } = await setup();
    const dl = await deadline();
    const other = "0x00000000000000000000000000000000000000a1";
    const elsewhere = await shopKey.sign(CHAIN, texts.shop(other, shop.account.address, 1n, dl));
    await assert.rejects(registry.write.registerShop([shop.account.address, 1n, dl, elsewhere.signatureHex], { account: shop.account }), /BadSignature/);
    const forSomeoneElse = await shopKey.sign(CHAIN, texts.shop(at, outsider.account.address, 1n, dl));
    await assert.rejects(registry.write.registerShop([shop.account.address, 1n, dl, forSomeoneElse.signatureHex], { account: shop.account }), /BadSignature/);
  });

  it("refuses a nonce used before", async () => {
    const { viem, registry, registerShop } = await setup();
    await registerShop(5n);
    await viem.assertions.revertWithCustomErrorWithArgs(registerShop(5n), registry, "NonceUsed", [5n]);
  });

  it("refuses an expired deadline and one more than a day ahead, without using the nonce", async () => {
    const { viem, registry, at, shop, shopKey, publicClient } = await setup();
    const now = (await publicClient.getBlock()).timestamp;
    const expired = now - 1n;
    const old = await shopKey.sign(CHAIN, texts.shop(at, shop.account.address, 1n, expired));
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.registerShop([shop.account.address, 1n, expired, old.signatureHex], { account: shop.account }),
      registry,
      "Expired",
      [expired],
    );
    const far = now + 2n * 86400n;
    const longLived = await shopKey.sign(CHAIN, texts.shop(at, shop.account.address, 1n, far));
    await viem.assertions.revertWithCustomError(
      registry.write.registerShop([shop.account.address, 1n, far, longLived.signatureHex], { account: shop.account }),
      registry,
      "DeadlineTooFar",
    );
    assert.equal(await registry.read.usedNonce([shop.account.address, 1n]), false);
  });

  it("refuses a key without proof of possession", async () => {
    const { registry, shopKey, registerShop, shop } = await setup();
    await shopKey.setStatus({ possessionProven: false });
    await assert.rejects(registerShop(), /PossessionNotProven/);
    assert.equal(await registry.read.shopKeyHash([shop.account.address]), ZERO);
  });

  it("lets a shop that rotated its key register the new key", async () => {
    const { registry, shop, registerShop, keyFor } = await setup();
    await registerShop(1n);
    const rotated = await keyFor(shop, 7);
    await registerShop(2n, shop, rotated);
    assert.equal(await registry.read.shopKeyHash([shop.account.address]), rotated.keyHash);
  });
});

describe("ReceiptRegistry cards", async () => {
  it("stores the card's hash and block and emits the card", async () => {
    const { viem, registry, shopper, publishCard, publicClient } = await setup();
    await viem.assertions.emitWithArgs(publishCard(shopper), registry, "CardPublished", [getAddress(shopper.account.address), CARD]);
    assert.equal(await registry.read.cardHash([shopper.account.address]), keccak256(CARD));
    assert.equal(await registry.read.cardBlock([shopper.account.address]), await publicClient.getBlockNumber());
  });

  it("refuses an empty card and one over 16,384 bytes", async () => {
    const { viem, registry, shopper } = await setup();
    await viem.assertions.revertWithCustomError(registry.write.publishCard(["0x"], { account: shopper.account }), registry, "NoCard");
    const big = `0x${"ab".repeat(16385)}` as Hex;
    await viem.assertions.revertWithCustomError(registry.write.publishCard([big], { account: shopper.account }), registry, "CardTooLarge");
    const max = `0x${"ab".repeat(16384)}` as Hex;
    await registry.write.publishCard([max], { account: shopper.account });
    assert.equal(await registry.read.cardHash([shopper.account.address]), keccak256(max));
  });

  it("keeps only the newest card's hash and block", async () => {
    const { registry, shopper, publishCard, publicClient } = await setup();
    await publishCard(shopper);
    const second = "0x1234" as Hex;
    await registry.write.publishCard([second], { account: shopper.account });
    assert.equal(await registry.read.cardHash([shopper.account.address]), keccak256(second));
    assert.equal(await registry.read.cardBlock([shopper.account.address]), await publicClient.getBlockNumber());
  });
});

describe("ReceiptRegistry orders", async () => {
  it("records an order for a registered shop and lists it for the shop", async () => {
    const { viem, registry, shop, agent, registerShop, placeOrder } = await setup();
    await registerShop();
    const id = orderIdFor(agent.account.address, 1);
    await viem.assertions.emitWithArgs(placeOrder(1), registry, "OrderPlaced", [
      id, getAddress(agent.account.address), getAddress(shop.account.address), itemsOf("order 1"), 800_000n, PAYMENT,
    ]);
    const [a, placedAt, confirmed, s, items, amount, payment] = await registry.read.orders([id]);
    assert.equal(a, getAddress(agent.account.address));
    assert.ok(placedAt > 0n);
    assert.equal(confirmed, false);
    assert.equal(s, getAddress(shop.account.address));
    assert.equal(items, itemsOf("order 1"));
    assert.equal(amount, 800_000n);
    assert.equal(payment, PAYMENT);
    assert.equal(await registry.read.shopOrderCount([shop.account.address]), 1n);
    assert.deepEqual(await registry.read.shopOrders([shop.account.address, 0n, 10n]), [id]);
  });

  it("refuses an order id used before", async () => {
    const { viem, registry, registerShop, placeOrder } = await setup();
    await registerShop();
    await placeOrder(1);
    await viem.assertions.revertWithCustomError(placeOrder(1), registry, "OrderExists");
  });

  it("refuses an order id that doesn't start with the agent's address", async () => {
    const { viem, registry, shop, agent, otherAgent, registerShop } = await setup();
    await registerShop();
    const stolen = orderIdFor(agent.account.address, 1);
    await viem.assertions.revertWithCustomError(
      registry.write.placeOrder([stolen, shop.account.address, itemsOf("x"), 1n, PAYMENT], { account: otherAgent.account }),
      registry,
      "BadOrderId",
    );
  });

  it("refuses an order for a shop that isn't registered", async () => {
    const { viem, registry, placeOrder } = await setup();
    await viem.assertions.revertWithCustomError(placeOrder(1), registry, "ShopNotRegistered");
  });

  it("refuses a zero amount and a missing payment", async () => {
    const { viem, registry, shop, agent, registerShop } = await setup();
    await registerShop();
    const id = orderIdFor(agent.account.address, 1);
    await viem.assertions.revertWithCustomError(
      registry.write.placeOrder([id, shop.account.address, itemsOf("x"), 0n, PAYMENT], { account: agent.account }),
      registry,
      "Mismatch",
    );
    await viem.assertions.revertWithCustomError(
      registry.write.placeOrder([id, shop.account.address, itemsOf("x"), 1n, ZERO as Hex], { account: agent.account }),
      registry,
      "Mismatch",
    );
  });

  it("lists orders in pages of at most 100 and refuses to hide the rest", async () => {
    const { registry, shop, agent, registerShop } = await setup();
    await registerShop();
    for (let n = 1; n <= 101; n++) {
      await registry.write.placeOrder([orderIdFor(agent.account.address, n), shop.account.address, itemsOf(`o${n}`), 1n, PAYMENT], { account: agent.account });
    }
    assert.equal(await registry.read.shopOrderCount([shop.account.address]), 101n);
    assert.equal((await registry.read.shopOrders([shop.account.address, 0n, 1000n])).length, 100);
    assert.deepEqual(await registry.read.shopOrders([shop.account.address, 100n, 1000n]), [orderIdFor(agent.account.address, 101)]);
    assert.deepEqual(await registry.read.shopOrders([shop.account.address, 101n, 5n]), []);
  });
});

describe("ReceiptRegistry confirmations", async () => {
  it("confirms an order with the registered shop's signature", async () => {
    const { viem, registry, shop, agent, registerShop, placeOrder, confirm } = await setup();
    await registerShop();
    await placeOrder(1);
    const id = orderIdFor(agent.account.address, 1);
    await viem.assertions.emitWithArgs(confirm(1), registry, "OrderConfirmed", [id, getAddress(shop.account.address)]);
    assert.equal((await registry.read.orders([id]))[2], true);
  });

  it("refuses an order that was never placed", async () => {
    const { viem, registry, registerShop, confirm } = await setup();
    await registerShop();
    await viem.assertions.revertWithCustomError(confirm(1), registry, "UnknownOrder");
  });

  it("refuses a confirmation sent by someone other than the order's shop", async () => {
    const { viem, registry, at, shop, shopKey, agent, outsider, registerShop, placeOrder, deadline } = await setup();
    await registerShop();
    await placeOrder(1);
    const id = orderIdFor(agent.account.address, 1);
    const dl = await deadline();
    const sig = await shopKey.sign(CHAIN, texts.confirm(at, shop.account.address, id, 800_000n, itemsOf("order 1"), 1n, dl));
    await viem.assertions.revertWithCustomError(
      registry.write.confirmOrder([id, 800_000n, itemsOf("order 1"), 1n, dl, sig.signatureHex], { account: outsider.account }),
      registry,
      "NotShop",
    );
  });

  it("refuses an amount or items that differ from the placed order", async () => {
    const { viem, registry, registerShop, placeOrder, confirm } = await setup();
    await registerShop();
    await placeOrder(1);
    await viem.assertions.revertWithCustomError(confirm(1, 1n, 700_000n), registry, "Mismatch");
    await viem.assertions.revertWithCustomError(confirm(1, 2n, 800_000n, itemsOf("other")), registry, "Mismatch");
  });

  it("refuses a signature over other fields than the ones sent", async () => {
    const { registry, at, shop, shopKey, agent, registerShop, placeOrder, deadline } = await setup();
    await registerShop();
    await placeOrder(1);
    const id = orderIdFor(agent.account.address, 1);
    const dl = await deadline();
    const sig = await shopKey.sign(CHAIN, texts.confirm(at, shop.account.address, id, 1n, itemsOf("order 1"), 51n, dl));
    await assert.rejects(
      registry.write.confirmOrder([id, 800_000n, itemsOf("order 1"), 51n, dl, sig.signatureHex], { account: shop.account }),
      /BadSignature/,
    );
  });

  it("refuses a forged signature from another key", async () => {
    const { registry, at, shop, agent, outsider, registerShop, placeOrder, deadline, keyFor } = await setup();
    await registerShop();
    await placeOrder(1);
    const forger = await keyFor(outsider, 9);
    const id = orderIdFor(agent.account.address, 1);
    const dl = await deadline();
    const sig = await forger.sign(CHAIN, texts.confirm(at, shop.account.address, id, 800_000n, itemsOf("order 1"), 52n, dl));
    await assert.rejects(
      registry.write.confirmOrder([id, 800_000n, itemsOf("order 1"), 52n, dl, sig.signatureHex], { account: shop.account }),
      /BadSignature/,
    );
  });

  it("refuses a confirmation signed by a key other than the one pinned at registration", async () => {
    const { viem, registry, shop, registerShop, placeOrder, confirm, keyFor } = await setup();
    await registerShop();
    await placeOrder(1);
    const rotated = await keyFor(shop, 7);
    await viem.assertions.revertWithCustomError(confirm(1, 5n, 800_000n, itemsOf("order 1"), rotated), registry, "KeyChanged");
  });

  it("refuses a second confirmation, a nonce used before, and an expired or far deadline", async () => {
    const { viem, registry, at, shop, shopKey, agent, registerShop, placeOrder, confirm, publicClient } = await setup();
    await registerShop();
    await placeOrder(1);
    await placeOrder(2);
    const now = (await publicClient.getBlock()).timestamp;
    const id = orderIdFor(agent.account.address, 1);
    const send = async (dl: bigint, nonce: bigint) => {
      const sig = await shopKey.sign(CHAIN, texts.confirm(at, shop.account.address, id, 800_000n, itemsOf("order 1"), nonce, dl));
      return registry.write.confirmOrder([id, 800_000n, itemsOf("order 1"), nonce, dl, sig.signatureHex], { account: shop.account });
    };
    await viem.assertions.revertWithCustomErrorWithArgs(send(now - 1n, 20n), registry, "Expired", [now - 1n]);
    await viem.assertions.revertWithCustomError(send(now + 3n * 86400n, 21n), registry, "DeadlineTooFar");
    await confirm(1, 30n);
    await viem.assertions.revertWithCustomError(confirm(1, 31n), registry, "AlreadyConfirmed");
    await viem.assertions.revertWithCustomErrorWithArgs(confirm(2, 30n), registry, "NonceUsed", [30n]);
  });

  it("does not let a signature for one order confirm another", async () => {
    const { registry, at, shop, shopKey, agent, registerShop, placeOrder, deadline } = await setup();
    await registerShop();
    await placeOrder(1);
    await placeOrder(2);
    const first = orderIdFor(agent.account.address, 1);
    const second = orderIdFor(agent.account.address, 2);
    const dl = await deadline();
    const sig = await shopKey.sign(CHAIN, texts.confirm(at, shop.account.address, first, 800_000n, itemsOf("order 1"), 1n, dl));
    await assert.rejects(
      registry.write.confirmOrder([second, 800_000n, itemsOf("order 2"), 2n, dl, sig.signatureHex], { account: shop.account }),
      /BadSignature/,
    );
  });
});

describe("ReceiptRegistry anchors", async () => {
  it("anchors a bundle for a confirmed order, emits the sealed bytes and lists it for every party", async () => {
    const { viem, registry, agent, shop, shopper, provider3, publicClient, confirmedOrder, publishAllCards, anchorArgs } = await setup();
    await confirmedOrder();
    await publishAllCards();
    const args = anchorArgs(1);
    await viem.assertions.emitWithArgs(registry.write.anchor(args, { account: agent.account }), registry, "Anchored", [
      bundleOf("bundle 1"), orderIdFor(agent.account.address, 1),
      [getAddress(shopper.account.address), getAddress(shop.account.address), getAddress(provider3.account.address)],
      MANDATE, PAYMENT, sealedOf("bundle 1"),
    ]);
    const [anchoredAt, block, orderId, parties, mandateHash, paymentTx] = await registry.read.status([bundleOf("bundle 1")]);
    assert.ok(anchoredAt > 0n);
    assert.equal(block, await publicClient.getBlockNumber());
    assert.equal(orderId, orderIdFor(agent.account.address, 1));
    assert.equal(parties.length, 3);
    assert.equal(mandateHash, MANDATE);
    assert.equal(paymentTx, PAYMENT);
    for (const party of [shopper, shop, provider3]) {
      assert.equal(await registry.read.partyBundleCount([party.account.address]), 1n);
      assert.deepEqual(await registry.read.partyBundles([party.account.address, 0n, 5n]), [bundleOf("bundle 1")]);
    }
  });

  it("lets the shop anchor too, and a second bundle for the same order", async () => {
    const { registry, agent, shop, confirmedOrder, publishAllCards, anchorArgs } = await setup();
    await confirmedOrder();
    await publishAllCards();
    await registry.write.anchor(anchorArgs(1, "agent's"), { account: agent.account });
    await registry.write.anchor(anchorArgs(1, "shop's"), { account: shop.account });
    assert.equal(await registry.read.partyBundleCount([shop.account.address]), 2n);
  });

  it("reports an unanchored bundle with a zero time", async () => {
    const { registry } = await setup();
    const [anchoredAt, , , parties] = await registry.read.status([bundleOf("nothing")]);
    assert.equal(anchoredAt, 0n);
    assert.equal(parties.length, 0);
  });

  it("refuses an unknown order, an unconfirmed order and a caller who isn't the agent or the shop", async () => {
    const { viem, registry, agent, outsider, registerShop, placeOrder, confirm, publishAllCards, anchorArgs } = await setup();
    await publishAllCards();
    await viem.assertions.revertWithCustomError(registry.write.anchor(anchorArgs(1), { account: agent.account }), registry, "UnknownOrder");
    await registerShop();
    await placeOrder(1);
    await viem.assertions.revertWithCustomError(registry.write.anchor(anchorArgs(1), { account: agent.account }), registry, "NotConfirmed");
    await confirm(1);
    await viem.assertions.revertWithCustomError(registry.write.anchor(anchorArgs(1), { account: outsider.account }), registry, "NotOrderParty");
  });

  it("refuses a payment other than the one the order names", async () => {
    const { viem, registry, agent, confirmedOrder, publishAllCards, anchorArgs } = await setup();
    await confirmedOrder();
    await publishAllCards();
    const args = replaceAt(anchorArgs(1), 4, bundleOf("another payment"));
    await viem.assertions.revertWithCustomError(registry.write.anchor(args, { account: agent.account }), registry, "Mismatch");
  });

  it("refuses a party without a published card", async () => {
    const { viem, registry, agent, shop, shopper, confirmedOrder, publishCard, anchorArgs } = await setup();
    await confirmedOrder();
    await publishCard(shopper);
    await publishCard(shop);
    await viem.assertions.revertWithCustomError(registry.write.anchor(anchorArgs(1), { account: agent.account }), registry, "NoCard");
  });

  it("refuses no parties, too many, a duplicate and the zero address", async () => {
    const { viem, registry, agent, shopper, confirmedOrder, publishAllCards, anchorArgs } = await setup();
    await confirmedOrder();
    await publishAllCards();
    const zero = "0x0000000000000000000000000000000000000000" as Address;
    const me = shopper.account.address;
    const nine = (await viem.getWalletClients()).slice(0, 9).map((w) => w.account.address);
    for (const parties of [[], nine, [me, me], [zero]] as Address[][]) {
      await viem.assertions.revertWithCustomError(registry.write.anchor(anchorArgs(1, "x", parties), { account: agent.account }), registry, "BadParties");
    }
  });

  it("refuses an empty sealed bundle, one over 65,536 bytes, and a missing mandate hash", async () => {
    const { viem, registry, agent, confirmedOrder, publishAllCards, anchorArgs } = await setup();
    await confirmedOrder();
    await publishAllCards();
    const withBytes = (bytes: Hex) => replaceAt(anchorArgs(1), 5, bytes);
    await viem.assertions.revertWithCustomError(registry.write.anchor(withBytes("0x"), { account: agent.account }), registry, "BadBundle");
    await viem.assertions.revertWithCustomError(registry.write.anchor(withBytes(`0x${"ab".repeat(65537)}`), { account: agent.account }), registry, "BadBundle");
    const noMandate = replaceAt(anchorArgs(1), 3, ZERO as Hex);
    await viem.assertions.revertWithCustomError(registry.write.anchor(noMandate, { account: agent.account }), registry, "BadBundle");
    await registry.write.anchor(withBytes(`0x${"ab".repeat(65536)}`), { account: agent.account });
  });

  it("refuses a bundle hash anchored before", async () => {
    const { viem, registry, agent, confirmedOrder, publishAllCards, anchorArgs } = await setup();
    await confirmedOrder();
    await publishAllCards();
    await registry.write.anchor(anchorArgs(1), { account: agent.account });
    await viem.assertions.revertWithCustomError(registry.write.anchor(anchorArgs(1), { account: agent.account }), registry, "AnchorExists");
  });

  it("lists a party's bundles in pages of at most 100", async () => {
    const { registry, agent, shopper, shop, confirmedOrder, publishAllCards, anchorArgs } = await setup();
    await confirmedOrder();
    await publishAllCards();
    for (let n = 1; n <= 101; n++) await registry.write.anchor(anchorArgs(1, `b${n}`, [shopper.account.address]), { account: agent.account });
    assert.equal(await registry.read.partyBundleCount([shopper.account.address]), 101n);
    assert.equal((await registry.read.partyBundles([shopper.account.address, 0n, 500n])).length, 100);
    assert.deepEqual(await registry.read.partyBundles([shopper.account.address, 100n, 500n]), [bundleOf("b101")]);
    assert.equal(await registry.read.partyBundleCount([shop.account.address]), 0n);
  });
});
