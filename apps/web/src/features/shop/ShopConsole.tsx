import { fromBase64, parseAddress } from "@qorechain/qoresign";
import { useCallback, useEffect, useState } from "react";
import { bytesToHex, type Address, type Hex } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { REGISTRY_ABI } from "../../chain/generated/contracts";
import { signText } from "../../chain/qorex";
import { CHAIN_ID, EVM_CHAIN_ID, chainNow } from "../../chain/rest";
import { useRegistry } from "../../chain/useRegistry";
import { AddressFull } from "../../ui/AddressFull";
import { Notice } from "../../ui/Notice";
import { TryAgain } from "../../ui/TryAgain";
import { explain } from "../refusals";
import { shopText } from "./confirmText";
import { OrderRow, type OrderTuple } from "./OrderRow";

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

  const load = useCallback(async () => {
    if (!registry || !client || !address) return;
    setFailed(false);
    try {
      const read = <T,>(functionName: string, args: readonly unknown[]) => client.readContract({ address: registry, abi: REGISTRY_ABI, functionName, args } as never) as Promise<T>;
      setRegistered((await read<Hex>("shopKeyHash", [address])) !== ZERO);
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

  return (
    <main className="page">
      <h1>Shop console</h1>
      <p>Register your shop once. Then confirm each order your customers' agents place, after checking that the payment arrived.</p>
      {!isConnected && <Notice tone="info">Connect QoreX with your shop's account.</Notice>}
      {!registry && <Notice tone="warning" title="Not deployed yet">The receipts contract isn't deployed on this network yet.</Notice>}
      {isConnected && address && registry && (
        <>
          <p><AddressFull address={parseAddress(address).bech32} label="Shop" /></p>
          {failed && <TryAgain onRetry={() => void load()} />}
          {registered === false && (
            <Notice tone="warning" title="This shop isn't registered, so it can't confirm orders.">
              <button type="button" disabled={busy} onClick={() => void register()}>{busy ? "Waiting for QoreX…" : "Register this shop"}</button>
            </Notice>
          )}
          {registered && <Notice tone="success">This shop is registered with its signing key.</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
          {orders && orders.length === 0 && <p className="muted">No agent has placed an order with this shop yet.</p>}
          {orders && orders.length > 0 && (
            <ul className="orders">{orders.map((o) => <OrderRow key={o.id} orderId={o.id} order={o.order} shop={address} onConfirmed={() => void load()} />)}</ul>
          )}
        </>
      )}
    </main>
  );
}
