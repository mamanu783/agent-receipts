import { parseAddress } from "@qorechain/qoresign";
import { Check } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { bytesToHex, type Address } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import { cardBytes, cardFromBytes, findCard } from "../../chain/cards";
import { REGISTRY_ABI } from "../../chain/generated/contracts";
import { CHAIN_ID, EVM_CHAIN_ID } from "../../chain/rest";
import { useRegistry } from "../../chain/useRegistry";
import { AddressFull } from "../../ui/AddressFull";
import { CopyButton } from "../../ui/CopyButton";
import { FileDrop } from "../../ui/FileDrop";
import { Notice } from "../../ui/Notice";
import { WalletButton } from "../../ui/WalletButton";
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

  const isPublished = published?.startsWith("Your card is published");
  const command = `pnpm --filter keys start register --address ${address ? parseAddress(address).bech32 : "qor1…"} --out ~/receipts-keys`;
  const stepDone = [Boolean(isPublished), Boolean(isPublished), Boolean(isPublished)];

  return (
    <main className="page-narrow py-8 lg:py-12">
      <h1 className="text-3xl font-medium sm:text-[40px] sm:leading-tight">Publish your <span className="hl">card</span></h1>
      <p className="mt-4 text-lg">Your card lets others seal receipts to you. First run the key tool on your own computer; it writes <code className="font-mono">card.json</code> and your private key file. Then open the card here.</p>
      {!isConnected && (
        <>
          <Notice tone="info">Connect QoreX to publish your card.</Notice>
          <WalletButton filled />
        </>
      )}
      {!registry && <Notice tone="warning" title="Not deployed yet">The receipts contract isn't deployed on this network yet.</Notice>}
      <ol className="mt-8 grid gap-5">
        <Step n={1} title="Run the key tool on your computer" done={stepDone[0]}>
          <div className="on-dark flex flex-col gap-3 rounded-[16px] bg-ink p-3 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 font-mono text-sm break-all text-lime">{command}</code>
            <CopyButton value={command} label="Copy" className="self-start sm:self-auto" />
          </div>
          <p className="mt-3 text-sm">Your recovery phrase is typed at a hidden prompt on your computer, never in this page.</p>
        </Step>
        <Step n={2} title="Open card.json here" done={stepDone[1]}>
          {isConnected && address ? (
            <>
              <p className="mb-3 text-sm"><AddressFull address={parseAddress(address).bech32} label="Account" /></p>
              <FileDrop label="Open card.json" hint="The card holds only public keys. Publishing sends one transaction from your account." accept=".json,application/json" disabled={busy || !registry} onFile={(f) => void onFile(f)} />
            </>
          ) : (
            <p className="text-sm text-muted">Connect QoreX first, with the account the card is for.</p>
          )}
        </Step>
        <Step n={3} title="Approve in QoreX" done={stepDone[2]}>
          {state && <Notice tone={state.tone}>{state.text}</Notice>}
          {published && <Notice tone={isPublished ? "success" : "warning"}>{published}</Notice>}
          {!state && !published && <p className="text-sm text-muted">QoreX asks you to approve the transaction; the page then reads your card back from the chain.</p>}
        </Step>
      </ol>
      <p className="mt-6 text-sm text-muted">A party without QoreX, such as a payment provider, publishes its card from the key tool instead (<code className="font-mono">keys publish</code>).</p>
    </main>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: ReactNode }) {
  return (
    <li className="card-tight grid grid-cols-[auto_1fr] gap-4 p-4 sm:p-6">
      <span className={`grid size-11 place-items-center rounded-full border border-ink text-lg font-semibold ${done ? "bg-lime" : "bg-mist"}`}>
        {done ? <Check aria-hidden className="size-5" /> : n}
        <span className="sr-only">{done ? `Step ${n}, done` : `Step ${n}`}</span>
      </span>
      <div className="min-w-0">
        <h2 className="mb-3 text-xl font-medium">{title}</h2>
        {children}
      </div>
    </li>
  );
}
