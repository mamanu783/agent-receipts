import { fromBase64, parseAddress } from "@qorechain/qoresign";
import { useEffect, useState } from "react";
import { bytesToHex, keccak256, stringToBytes, type Address, type Hex } from "viem";
import { useWriteContract } from "wagmi";
import { canonicalJson } from "../../chain/canonical";
import { REGISTRY_ABI } from "../../chain/generated/contracts";
import { readPayment } from "../../chain/payment";
import { signText } from "../../chain/qorex";
import { CHAIN_ID, EVM_CHAIN_ID, chainNow } from "../../chain/rest";
import { useRegistry } from "../../chain/useRegistry";
import { formatQor, formatUtc } from "../../ui/format";
import { Notice } from "../../ui/Notice";
import { explain } from "../refusals";
import { confirmText } from "./confirmText";

export type OrderTuple = readonly [Address, bigint, boolean, Address, Hex, bigint, Hex];

/** What the shop sees about the payment before it signs: read again from the chain, never from the agent. */
type PaymentState = { state: "reading" } | { state: "ok" } | { state: "bad" | "unknown"; why: string };

/** One order: its payment check, an optional cart check, and the confirm button. */
export function OrderRow({ orderId, order, shop, onConfirmed }: { orderId: Hex; order: OrderTuple; shop: Address; onConfirmed: () => void }) {
  const { registry, client } = useRegistry();
  const { writeContractAsync } = useWriteContract();
  const [payment, setPayment] = useState<PaymentState>({ state: "reading" });
  const [cartNote, setCartNote] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [agent, , confirmed, , itemsHash, amount, paymentTx] = order;

  useEffect(() => {
    let live = true;
    readPayment(paymentTx)
      .then((p) => {
        if (!live) return;
        if (p.from !== parseAddress(agent).bech32) setPayment({ state: "bad", why: "The payment was not sent by the agent that placed this order." });
        else if (p.to !== parseAddress(shop).bech32) setPayment({ state: "bad", why: "The payment was not sent to your shop." });
        else if (p.amount !== amount.toString()) setPayment({ state: "bad", why: "The payment's amount isn't the order's amount." });
        else if (p.memo !== `receipts:${orderId}`) setPayment({ state: "bad", why: "The payment's memo doesn't name this order." });
        else setPayment({ state: "ok" });
      })
      .catch((e: Error) => live && setPayment({ state: "unknown", why: e.message }));
    return () => { live = false; };
  }, [paymentTx, agent, shop, amount, orderId]);

  async function checkCart(file: File | undefined) {
    if (!file) return;
    if (file.size > 65_536) return setCartNote("That file is too large to be a cart.");
    try {
      const c = JSON.parse(await file.text()) as { shop?: string; category?: string; items?: unknown };
      const hash = keccak256(stringToBytes(canonicalJson({ shop: String(c.shop).toLowerCase(), category: c.category, items: c.items })));
      setCartNote(hash === itemsHash ? "The cart matches what the order recorded." : "This cart is not the one the order recorded.");
    } catch {
      setCartNote("That file isn't a cart.");
    }
  }

  async function confirm() {
    if (!registry || !client) return;
    setError(undefined);
    setBusy(true);
    try {
      const nonce = BigInt(bytesToHex(crypto.getRandomValues(new Uint8Array(7))));
      const deadline = (await chainNow()) + 1800n;
      const text = confirmText(registry, shop, orderId, amount, itemsHash, nonce, deadline);
      const signed = await signText({ chainId: CHAIN_ID, signer: parseAddress(shop).bech32, text });
      const pq = bytesToHex(fromBase64((signed.pq as { signature: string }).signature));
      const args = [orderId, amount, itemsHash, nonce, deadline, pq] as const;
      await client.simulateContract({ address: registry, abi: REGISTRY_ABI, functionName: "confirmOrder", args, account: shop });
      const hash = await writeContractAsync({ address: registry, abi: REGISTRY_ABI, functionName: "confirmOrder", args, chainId: EVM_CHAIN_ID });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The registry refused the confirmation.");
      onConfirmed();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="order">
      <div><code>{orderId}</code></div>
      <div>{formatQor(amount)} QOR · placed {formatUtc(order[1])}</div>
      <div className="muted">Agent {agent} · payment {paymentTx}</div>
      {payment.state === "reading" && <p className="muted">Checking the payment on chain…</p>}
      {payment.state === "ok" && <Notice tone="success">The payment is on chain: {formatQor(amount)} QOR from the agent to your shop, naming this order.</Notice>}
      {(payment.state === "bad" || payment.state === "unknown") && <Notice tone={payment.state === "bad" ? "error" : "warning"}>{payment.why}</Notice>}
      <label className="file"><span>Check the cart (optional)</span><input type="file" accept=".json,application/json" onChange={(e) => void checkCart(e.target.files?.[0])} /></label>
      {cartNote && <p className="muted">{cartNote}</p>}
      {confirmed ? <Notice tone="success">Confirmed.</Notice> : (
        <button type="button" disabled={busy || payment.state !== "ok"} onClick={() => void confirm()}>{busy ? "Waiting for QoreX…" : "Confirm in QoreX"}</button>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </li>
  );
}
