import { parseAddress } from "@qorechain/qoresign";
import { useCallback, useEffect, useState } from "react";
import { bytesToHex, type Address } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { cardBytes, cardFromBytes, findCard } from "../../chain/cards";
import { REGISTRY_ABI } from "../../chain/generated/contracts";
import { CHAIN_ID, EVM_CHAIN_ID } from "../../chain/rest";
import { useRegistry } from "../../chain/useRegistry";
import { AddressFull } from "../../ui/AddressFull";
import { Notice } from "../../ui/Notice";
import { explain } from "../refusals";

/** The registry refuses a card over this size. */
const MAX_CARD_BYTES = 16_384;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type State = { tone: "info" | "success" | "error"; text: string } | undefined;

/** Opens `card.json` from the key tool and publishes it from the connected wallet. */
export function CardsPage() {
  const { address, isConnected } = useAccount();
  const { registry, client } = useRegistry();
  const { writeContractAsync } = useWriteContract();
  const [published, setPublished] = useState<string>();
  const [state, setState] = useState<State>();
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!registry || !client || !address) return;
    try {
      const block = (await client.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "cardBlock", args: [address] })) as bigint;
      if (block === 0n) return setPublished(undefined);
      const found = await findCard(client as never, registry, address);
      setPublished(`Your card is published (block ${found.block}).`);
    } catch {
      setPublished("Your card's status couldn't be read right now.");
    }
  }, [registry, client, address]);
  useEffect(() => { void refresh(); }, [refresh]);

  async function onFile(file: File | undefined) {
    if (!file || !registry || !client || !address) return;
    setState(undefined);
    if (file.size > MAX_CARD_BYTES) return setState({ tone: "error", text: "That file is too large to be a card." });
    setBusy(true);
    try {
      const card = cardFromBytes(new Uint8Array(await file.arrayBuffer()));
      if (card.address !== parseAddress(address).bech32) throw new Error(`This card is for ${card.address}, not for the account connected here.`);
      if (card.chainId !== CHAIN_ID) throw new Error(`This card is for ${card.chainId}, not ${CHAIN_ID}.`);
      const data = bytesToHex(cardBytes(card));
      const request = { address: registry, abi: REGISTRY_ABI, functionName: "publishCard", args: [data], account: address, chainId: EVM_CHAIN_ID } as const;
      await client.simulateContract(request);
      setState({ tone: "info", text: "Approve the transaction in QoreX…" });
      const hash = await writeContractAsync({ address: registry, abi: REGISTRY_ABI, functionName: "publishCard", args: [data], chainId: EVM_CHAIN_ID });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The registry refused the card.");
      await readBack();
      setState({ tone: "success", text: "Your card is published and reads back from the chain. Others can now seal receipts to you." });
      await refresh();
    } catch (error) {
      setState({ tone: "error", text: explain(error) });
    } finally {
      setBusy(false);
    }

    async function readBack() {
      // A node can still answer from the block before the receipt: read again for a few seconds.
      for (let attempt = 0; ; attempt++) {
        try {
          await findCard(client as never, registry as Address, address as string);
          return;
        } catch (error) {
          if (attempt >= 3) throw error;
          await sleep(2500);
        }
      }
    }
  }

  return (
    <main className="page">
      <h1>Publish your card</h1>
      <p>Your card lets others seal receipts to you. First run the key tool on your own computer; it writes <code>card.json</code> and your private key file. Then open the card here.</p>
      {!isConnected && <Notice tone="info">Connect QoreX to publish your card.</Notice>}
      {!registry && <Notice tone="warning" title="Not deployed yet">The receipts contract isn't deployed on this network yet.</Notice>}
      {isConnected && address && (
        <>
          <p><AddressFull address={parseAddress(address).bech32} label="Account" /></p>
          {published && <Notice tone="info">{published}</Notice>}
          <label className="file">
            <span>Open <code>card.json</code></span>
            <input type="file" accept=".json,application/json" disabled={busy || !registry} onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
          {state && <Notice tone={state.tone}>{state.text}</Notice>}
          <p className="muted">A party without QoreX, such as a payment provider, publishes its card from the key tool instead (<code>keys publish</code>).</p>
        </>
      )}
    </main>
  );
}
