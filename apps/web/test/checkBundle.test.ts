import { readFileSync } from "node:fs";
import { deriveClassicalKey, messagePqSignBytes, parseAddress, pqSign, signMessage, toBase64 } from "@qorechain/qoresign";
import { deriveUnifiedAccount } from "@qorechain/sdk";
import { describe, expect, it } from "vitest";
import { keccak256, stringToBytes, toHex, type Address, type Hex } from "viem";
import { canonicalJson } from "../src/chain/canonical";
import { approvalText } from "../src/chain/texts";
import { checkBundle, type CheckContext } from "../src/features/disputes/checkBundle";
import type { BundleEvidence } from "../src/features/disputes/bundle";
import { shopsHash } from "../src/features/mandate/mandateText";

const PHRASE = "test test test test test test test test test test test junk";
const REGISTRY = "0x00000000000000000000000000000000000000a1" as Address;
const payment = JSON.parse(readFileSync(new URL("./fixtures/payment-tx.json", import.meta.url), "utf8"));
const ORDER_ID = `0x${"ab".repeat(32)}` as Hex;
const BUNDLE_HASH = `0x${"cd".repeat(32)}` as Hex;
const zero = "0x0000000000000000000000000000000000000000" as Address;

/** A shopper, a shop and an agent with throwaway keys, a signed mandate and confirmation, and a fake chain. */
async function world(opts: { amount?: bigint; max?: bigint; category?: string; unreachable?: boolean; rotateShop?: boolean; badPayment?: boolean; unanchored?: boolean; unproven?: boolean; badMemo?: boolean; anchorOther?: boolean; otherAgent?: boolean } = {}) {
  const [shopper, shop, agent] = await Promise.all([1, 2, 3].map((i) => deriveUnifiedAccount(PHRASE, i)));
  const amount = opts.amount ?? 800_000n;
  const category = opts.category ?? "groceries";
  const items = [{ name: "Rice", quantity: 1, unitPrice: amount.toString() }];
  const itemsHash = keccak256(stringToBytes(canonicalJson({ shop: shop.evm.toLowerCase(), category, items })));
  const shops = [shop.evm.toLowerCase()];
  const mandate = approvalText("receipts-v1", "mandate", [REGISTRY, shopper.evm, (opts.otherAgent ? shopper.evm : agent.evm), opts.max ?? 1_000_000n, "groceries", shopsHash(shops), 4_000_000_000n, 1n]);
  const mandateSig = signMessage({ chainId: "qorechain-diana", signer: shopper.cosmos, data: mandate, classicalKey: deriveClassicalKey({ mnemonic: PHRASE, type: "eth_secp256k1", index: 1 }), pqKey: shopper.pqc });
  const confirm = approvalText("receipts-v1", "confirm", [REGISTRY, shop.evm, ORDER_ID, amount, itemsHash, 5n, 6n]);
  const confirmSig = toBase64(pqSign(shop.pqc.secretKey, messagePqSignBytes("qorechain-diana", confirm)));
  const paymentTx = `0x${payment.tx_response.txhash.toLowerCase()}` as Hex;

  const shopKey = opts.rotateShop ? keccak256("0x1234") : keccak256(toHex(shop.pqc.publicKey));
  const order = [agent.evm as Address, 1_900_000_000n, true, shop.evm as Address, itemsHash, amount, paymentTx] as const;
  const client = {
    async readContract({ functionName }: { functionName: string }) {
      if (opts.unreachable) throw new Error("fetch failed");
      if (functionName === "status") return opts.unanchored ? [0n, 0n, ORDER_ID, []] : [1_900_000_100n, 777n, opts.anchorOther ? (`0x${"ee".repeat(32)}` as Hex) : ORDER_ID, [shopper.evm, shop.evm, zero]];
      if (functionName === "orders") return order;
      if (functionName === "confirmText") return confirm;
      if (functionName === "shopKeyHash") return shopKey;
      throw new Error(`unexpected ${functionName}`);
    },
  };
  // The payment fixture is a real answer between two other accounts, so the fake REST rewrites its parties.
  const answer = structuredClone(payment);
  Object.assign(answer.tx.body.messages[0], { from_address: opts.badPayment ? shopper.cosmos : agent.cosmos, to_address: shop.cosmos, amount: [{ denom: "uqor", amount: amount.toString() }] });
  answer.tx.body.memo = opts.badMemo ? `receipts:0x${"ee".repeat(32)}` : `receipts:${ORDER_ID}`;
  const fetchImpl = (async (url: string) => {
    if (opts.unreachable) throw new TypeError("fetch failed");
    for (const a of [shopper, shop]) {
      if (String(url).endsWith(`/qorechain/pqc/v1/account/${a.cosmos}`)) {
        return Response.json({ found: true, account: { address: a.cosmos, public_key: toBase64(a.pqc.publicKey), algorithm_id: 1, key_type: "hybrid", possession_proven: !opts.unproven } });
      }
    }
    if (String(url).includes("/cosmos/tx/v1beta1/txs/")) return Response.json(answer);
    return new Response("{}", { status: 404 });
  }) as unknown as typeof fetch;

  const bundle: BundleEvidence = {
    kind: "agent-receipt", version: 1, orderId: ORDER_ID,
    mandate: { text: mandate, signature: mandateSig, shopper: parseAddress(shopper.evm).bech32, shops },
    cart: { shop: shop.evm.toLowerCase(), category, items },
    actions: [], confirmation: { text: confirm, signature: confirmSig, txHash: "0x1" },
    payment: { txHash: paymentTx, from: agent.cosmos, to: shop.cosmos, amount: amount.toString(), memo: `receipts:${ORDER_ID}` },
  };
  const ctx: CheckContext = { registry: REGISTRY, client: client as never, fetchImpl, rest: "https://rest.test" };
  return { bundle, ctx };
}

const status = (r: Awaited<ReturnType<typeof checkBundle>>, id: string) => r.checks.find((c) => c.id === id)?.status;

describe("checkBundle", () => {
  it("passes every check and says the agent stayed within the mandate", async () => {
    const { bundle, ctx } = await world();
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(r.checks.map((c) => c.status)).toEqual(["pass", "pass", "pass", "pass", "pass", "pass"]);
    expect(r.verdict).toEqual({ kind: "within", message: "The agent stayed within the mandate." });
  });

  it("says by how much the mandate was exceeded, with every check still passing", async () => {
    const { bundle, ctx } = await world({ amount: 1_300_000n });
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(r.checks.every((c) => c.status === "pass")).toBe(true);
    expect(r.verdict).toEqual({ kind: "over", message: "The agent exceeded the mandate by 0.3 QOR." });
  });

  it("refuses a receipt whose hash was never anchored, and gives no verdict", async () => {
    const { bundle, ctx } = await world({ unanchored: true });
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(status(r, "anchor")).toBe("fail");
    expect(r.checks.find((c) => c.id === "anchor")?.detail).toBe("This receipt doesn't match what was anchored on chain.");
    expect(r.verdict.kind).toBe("unverified");
  });

  it("fails a mandate whose text was changed after it was signed", async () => {
    const { bundle, ctx } = await world();
    bundle.mandate.text = bundle.mandate.text.replace("|1000000|", "|9000000|");
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(status(r, "mandate")).toBe("fail");
    expect(r.verdict.kind).toBe("unverified");
  });

  it("fails a payment that the agent did not send", async () => {
    const { bundle, ctx } = await world({ badPayment: true });
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(r.checks.find((c) => c.id === "payment")).toMatchObject({ status: "fail", detail: "The payment was not sent by the agent that placed the order." });
    expect(r.verdict.kind).toBe("unverified");
  });

  it("fails a mandate whose signing key has no proof of ownership", async () => {
    const { bundle, ctx } = await world({ unproven: true });
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(status(r, "mandate")).toBe("fail");
    expect(status(r, "confirmation")).not.toBe("pass");
  });

  it("fails a cart that isn't the one the order recorded, even when its total is the same", async () => {
    const { bundle, ctx } = await world();
    bundle.cart.items[0].quantity = 2;
    expect(status(await checkBundle(bundle, BUNDLE_HASH, ctx), "cart")).toBe("fail");
    const renamed = await world();
    renamed.bundle.cart.items[0].name = "Something else";
    const r = await checkBundle(renamed.bundle, BUNDLE_HASH, renamed.ctx);
    expect(r.checks.find((c) => c.id === "cart")).toMatchObject({ status: "fail", detail: "The cart in the receipt isn't the one the order recorded." });
  });

  it("fails a payment whose memo names another order", async () => {
    const { bundle, ctx } = await world({ badMemo: true });
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(r.checks.find((c) => c.id === "payment")).toMatchObject({ status: "fail", detail: "The payment's memo doesn't name this order." });
  });

  it("fails an anchor that was made for another order", async () => {
    const { bundle, ctx } = await world({ anchorOther: true });
    expect(status(await checkBundle(bundle, BUNDLE_HASH, ctx), "anchor")).toBe("fail");
  });

  it("fails a mandate that was given to a different agent than the one that placed the order", async () => {
    const { bundle, ctx } = await world({ otherAgent: true });
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(r.checks.find((c) => c.id === "mandate")).toMatchObject({ status: "fail", detail: "The order was placed by an agent the mandate wasn't given to." });
  });

  it("fails a confirmation signature that does not verify", async () => {
    const { bundle, ctx } = await world();
    const bytes = Buffer.from(bundle.confirmation.signature, "base64");
    bytes[10] ^= 1;
    bundle.confirmation.signature = bytes.toString("base64");
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(status(r, "confirmation")).toBe("fail");
  });

  it("warns, rather than passing or failing, when the shop changed its key since", async () => {
    const { bundle, ctx } = await world({ rotateShop: true });
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(status(r, "confirmation")).toBe("warn");
    expect(r.verdict.kind).toBe("within");
  });

  it("never turns an unreachable testnet into a pass or a verdict", async () => {
    const { bundle, ctx } = await world({ unreachable: true });
    const r = await checkBundle(bundle, BUNDLE_HASH, ctx);
    expect(r.checks.some((c) => c.status === "pass")).toBe(false);
    expect(r.checks.every((c) => c.status === "unknown")).toBe(true);
    expect(r.verdict.kind).toBe("unverified");
    expect(r.verdict.message).toContain("isn't answering");
  });
});
