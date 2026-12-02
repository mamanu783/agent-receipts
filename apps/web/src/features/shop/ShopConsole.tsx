import { fromBase64, parseAddress } from "@qorechain/qoresign";
import { useCallback, useEffect, useState } from "react";
import { bytesToHex, type Address, type Hex } from "viem";
import { Link } from "react-router-dom";
import { useAccount, useWriteContract } from "wagmi";
import { REGISTRY_ABI } from "../../chain/generated/contracts";
import { signText } from "../../chain/qorex";
import { CHAIN_ID, EVM_CHAIN_ID, chainNow } from "../../chain/rest";
import { useRegistry } from "../../chain/useRegistry";
import { AddressFull } from "../../ui/AddressFull";
import { Notice } from "../../ui/Notice";
import { StatusIcon } from "../../ui/StatusMark";
import { TryAgain } from "../../ui/TryAgain";
import { WalletButton } from "../../ui/WalletButton";
import { explain } from "../refusals";
import { shopText } from "./confirmText";
import { OrderRow, type OrderStatus, type OrderTuple } from "./OrderRow";

/** How many orders the console lists at once, newest first. The contract's own list is read to its count. */
const SHOWN = 20;
const ZERO = `0x${"0".repeat(64)}`;

/** The shop registers its signing key, sees the orders placed for it and confirms them. */
export function ShopConsole() {
  const { address, isConnected } = useAccount();
  const { registry, client } = useRegistry();
  const { writeContractAsync } = useWriteContract();
  const [registered, setRegistered] = useState<boolean>();
  const [orders, setOrders] = useState<{ id: Hex; order: OrderTuple }[]>();
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [cardBlock, setCardBlock] = useState<bigint>();
  const [statuses, setStatuses] = useState<Record<string, OrderStatus>>({});
  const onStatus = useCallback((id: Hex, status: OrderStatus) => setStatuses((m) => (m[id] === status ? m : { ...m, [id]: status })), []);

  const load = useCallback(async () => {
    if (!registry || !client || !address) return;
    setFailed(false);
    try {
      const read = <T,>(functionName: string, args: readonly unknown[]) => client.readContract({ address: registry, abi: REGISTRY_ABI, functionName, args } as never) as Promise<T>;
      setRegistered((await read<Hex>("shopKeyHash", [address])) !== ZERO);
      setCardBlock(await read<bigint>("cardBlock", [address]));
      const count = await read<bigint>("shopOrderCount", [address]);
      const start = count > BigInt(SHOWN) ? count - BigInt(SHOWN) : 0n;
      const ids = count === 0n ? [] : await read<Hex[]>("shopOrders", [address, start, BigInt(SHOWN)]);
      if (BigInt(ids.length) !== count - start) throw new Error("short page");
      const rows = await Promise.all(ids.map(async (id) => ({ id, order: await read<OrderTuple>("orders", [id]) })));
      setOrders(rows.reverse());
    } catch {
      setFailed(true);
    }
  }, [registry, client, address]);
  useEffect(() => { void load(); }, [load]);

  async function register() {
    if (!registry || !client || !address) return;
    setError(undefined);
    setBusy(true);
    try {
      const nonce = BigInt(bytesToHex(crypto.getRandomValues(new Uint8Array(7))));
      const deadline = (await chainNow()) + 1800n;
      const signed = await signText({ chainId: CHAIN_ID, signer: parseAddress(address).bech32, text: shopText(registry, address, nonce, deadline) });
      const pq = bytesToHex(fromBase64((signed.pq as { signature: string }).signature));
      const args = [address, nonce, deadline, pq] as const;
      await client.simulateContract({ address: registry, abi: REGISTRY_ABI, functionName: "registerShop", args, account: address as Address });
      const hash = await writeContractAsync({ address: registry, abi: REGISTRY_ABI, functionName: "registerShop", args, chainId: EVM_CHAIN_ID });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The registry refused the registration.");
      await load();
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  const groups: { id: OrderStatus; title: string }[] = [
    { id: "needs", title: "Needs confirming" },
    { id: "problem", title: "Payment problem" },
    { id: "confirmed", title: "Confirmed" },
  ];
  const statusOf = (o: { id: Hex; order: OrderTuple }): OrderStatus => (o.order[2] ? "confirmed" : statuses[o.id] ?? "needs");
  const sorted = orders ? [...orders].sort((a, b) => groups.findIndex((g) => g.id === statusOf(a)) - groups.findIndex((g) => g.id === statusOf(b))) : [];

  return (
    <main className="page py-8 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-medium sm:text-[40px] sm:leading-tight"><span className="hl">Shop console</span></h1>
        {isConnected && address && <p className="text-sm"><AddressFull address={parseAddress(address).bech32} label="Shop" /></p>}
      </div>
      <p className="mt-4 max-w-3xl text-lg">Register your shop once. Then confirm each order your customers' agents place, after checking that the payment arrived.</p>
      {!isConnected && (
        <>
          <Notice tone="info">Connect QoreX with your shop's account.</Notice>
          <WalletButton filled />
        </>
      )}
      {!registry && <Notice tone="warning" title="Not deployed yet">The receipts contract isn't deployed on this network yet.</Notice>}
      {isConnected && address && registry && (
        <>
          {failed && <TryAgain onRetry={() => void load()} />}
          <section className="card-tight mt-6 grid gap-3 p-4 sm:grid-cols-2 sm:p-5" aria-label="Setup">
            <p className="flex items-center gap-2">
              <StatusIcon status={cardBlock === undefined ? "checking" : cardBlock > 0n ? "pass" : "warn"} />
              {cardBlock === undefined ? "Reading the card…" : cardBlock > 0n ? <>Card published (block {cardBlock.toLocaleString("en-US")})</> : <>Card not published yet · <Link to="/cards" className="link">Publish a card</Link></>}
            </p>
            <p className="flex items-center gap-2">
              <StatusIcon status={registered === undefined ? "checking" : registered ? "pass" : "warn"} />
              {registered === undefined ? "Reading the registration…" : registered ? "This shop is registered with its signing key." : "This shop isn't registered, so it can't confirm orders."}
            </p>
          </section>
          {registered === false && (
            <Notice tone="warning" title="This shop isn't registered, so it can't confirm orders.">
              <p>You're pinning your current signing key to this shop. Confirmations signed by any other key will be refused.</p>
              <button type="button" className="btn btn-primary mt-2" disabled={busy} onClick={() => void register()}>{busy ? "Waiting for QoreX…" : "Register this shop"}</button>
            </Notice>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          {orders && orders.length === 0 && <p className="mt-6 text-muted">No agent has placed an order with this shop yet.</p>}
          {orders && orders.length > 0 && (
            <>
              <p className="mt-8 flex flex-wrap gap-2" aria-label="Orders by state">
                {groups.map((g) => <span key={g.id} className={`rounded-control border border-ink px-3 py-1.5 text-sm font-medium ${g.id === "needs" ? "bg-lime" : g.id === "problem" ? "bg-bad-bg" : "bg-mist"}`}>{g.title} <span className="num">({sorted.filter((o) => statusOf(o) === g.id).length})</span></span>)}
              </p>
              <ul className="orders mt-4 grid gap-4">
                {sorted.map((o, i) => {
                  const g = statusOf(o);
                  const first = i === 0 || statusOf(sorted[i - 1]) !== g;
                  return [
                    first ? <li key={`h-${g}`} className="mt-2"><h2 className="caption">{groups.find((x) => x.id === g)?.title}</h2></li> : null,
                    <OrderRow key={o.id} orderId={o.id} order={o.order} shop={address} onConfirmed={() => void load()} onStatus={onStatus} />,
                  ];
                })}
              </ul>
            </>
          )}
        </>
      )}
    </main>
  );
}
