import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { keccak256, type Address, type Hex } from "viem";
import { parseAddress } from "@qorechain/qoresign";
import { parseKeyFile } from "../../chain/keyFile";
import { useRegistry } from "../../chain/useRegistry";
import { Unreachable } from "../../chain/rest";
import { AddressFull } from "../../ui/AddressFull";
import { FileDrop } from "../../ui/FileDrop";
import { Notice } from "../../ui/Notice";
import { TryAgain } from "../../ui/TryAgain";
import { isBundleHash, readPaymentWithTime, readPublicFacts, type PublicFacts } from "../receipt/publicFacts";
import { parseBundle, type BundleEvidence } from "./bundle";
import { checkBundle, type Report } from "./checkBundle";
import { MAX_KEY_FILE_BYTES, MAX_SEALED_BYTES, listReceipts, openSealed, readSealed, type ListClient } from "./openReceipt";
import { ReceiptRow } from "./ReceiptRow";
import { ReceiptView, ReceiptChecking } from "./ReceiptView";

interface Opened {
  bundle: BundleEvidence;
  report: Report;
  hash: Hex;
  /** Public chain facts for the layout (amount, block, times); `undefined` if they couldn't be read. */
  facts?: PublicFacts;
  paymentTime?: bigint;
}

/** Refusals where nothing is wrong: the receipt simply isn't for this key file. */
const NOT_FOR_YOU = ["This receipt isn't sealed to you.", "This receipt was changed after it was sealed, or it isn't for you."];

/** Any party loads their key file and opens the receipts sealed to them; every check runs against the chain. */
export function DisputeCentre() {
  const { registry, client } = useRegistry();
  const { bundleHash } = useParams();
  const navigate = useNavigate();
  const [keyText, setKeyText] = useState<string>();
  const [account, setAccount] = useState<string>();
  const [receipts, setReceipts] = useState<Hex[]>();
  const [opened, setOpened] = useState<Opened>();
  const [error, setError] = useState<string>();
  const [unreachable, setUnreachable] = useState(false);
  const [busy, setBusy] = useState(false);
  const openedFor = useRef<string>();

  const run = async (work: () => Promise<void>) => {
    setError(undefined);
    setUnreachable(false);
    setBusy(true);
    try {
      await work();
    } catch (e) {
      if (e instanceof Unreachable) setUnreachable(true);
      else setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  async function loadKey(file: File | undefined) {
    if (!file) return;
    setOpened(undefined);
    setReceipts(undefined);
    setError(undefined);
    openedFor.current = undefined;
    if (file.size > MAX_KEY_FILE_BYTES) return setError("That file is too large to be a key file.");
    try {
      const text = await file.text();
      const parsed = parseKeyFile(text);
      setKeyText(text);
      setAccount(parsed.address);
      await run(async () => setReceipts(await listReceipts(client as unknown as ListClient, registry as Address, parseAddress(parsed.address).hex as Address)));
    } catch (e) {
      if (!(e instanceof Unreachable)) setError(e instanceof Error ? e.message : "That isn't a key file.");
      else setUnreachable(true);
    }
  }

  const show = async (sealed: Uint8Array | string, anchored?: Hex) => {
    const bytes = openSealed(sealed, keyText as string);
    const hash = keccak256(bytes);
    if (anchored && hash !== anchored) throw new Error("This receipt doesn't match what was anchored on chain.");
    const bundle = parseBundle(bytes);
    const report = await checkBundle(bundle, hash, { registry: registry as Address, client: client as never });
    // Public facts only shape the layout (amount, block, times); the checks above decide every result.
    const facts = await readPublicFacts(client as unknown as ListClient, registry as Address, hash).catch(() => undefined);
    const paymentTime = facts ? await readPaymentWithTime(facts.order.paymentTx).then((p) => p.time).catch(() => undefined) : undefined;
    setOpened({ bundle, report, hash, facts, paymentTime });
  };

  const openAnchored = (hash: Hex) => run(async () => show(await readSealed(client as unknown as ListClient, registry as Address, hash), hash));
  async function openFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_SEALED_BYTES * 2) return setError("That file is too large to be a sealed receipt.");
    const text = await file.text();
    await run(async () => show(text));
  }

  // The receipt in the address is opened once a key file is loaded; the key file itself is never kept.
  const wanted = bundleHash && isBundleHash(bundleHash) ? (bundleHash.toLowerCase() as Hex) : undefined;
  useEffect(() => {
    if (!wanted) {
      openedFor.current = undefined;
      setOpened(undefined);
      return;
    }
    if (!keyText || !registry || openedFor.current === wanted) return;
    openedFor.current = wanted;
    setOpened(undefined);
    void openAnchored(wanted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, keyText, registry]);

  const notForYou = error !== undefined && NOT_FOR_YOU.includes(error);

  return (
    <main className="page py-8 lg:py-12">
      <div className={opened ? "" : "mx-auto max-w-[860px]"}>
        <h1 className="text-3xl font-medium sm:text-[40px] sm:leading-tight"><span className="hl">Dispute centre</span></h1>
        <p className="mt-4 max-w-3xl text-lg">Open a receipt that was sealed to you. Your key file is read here on your device and never uploaded. Every signature, the payment and the anchor are checked against the chain.</p>
        {!registry && <Notice tone="warning" title="Not deployed yet">The receipts contract isn't deployed on this network yet.</Notice>}
        {bundleHash && !wanted && <Notice tone="error">That isn't a receipt hash.</Notice>}
        {registry && (
          <>
            {wanted && !keyText && <Notice tone="info">Choose your key file to open this receipt. <Link to={`/r/${wanted}`} className="link">See what anyone can check without one</Link>.</Notice>}
            <div className="mt-6">
              <FileDrop
                label={keyText ? "Use another key file" : "Choose your key file"}
                compact={Boolean(keyText)}
                hint={<>Your <code className="font-mono">.sealkey.json</code>, the file the key tool wrote. It opens receipts sealed to your account, and it never leaves this device.</>}
                accept=".json,application/json"
                onFile={(f) => void loadKey(f)}
              />
            </div>
            {account && <p className="mt-4"><AddressFull address={account} label="Key file for" /></p>}
            {error && !notForYou && <Notice tone="error">{error}</Notice>}
            {notForYou && (
              <Notice tone="neutral">
                <p>{error}</p>
                {wanted && <p><Link to={`/r/${wanted}`} className="link">See what anyone can check about it</Link></p>}
              </Notice>
            )}
            {unreachable && <TryAgain onRetry={() => keyText && void run(async () => (wanted && !opened ? show(await readSealed(client as unknown as ListClient, registry, wanted), wanted) : setReceipts(await listReceipts(client as unknown as ListClient, registry, parseAddress(account as string).hex as Address))))} />}
            {receipts && receipts.length === 0 && <p className="mt-4 text-muted">No receipt has been anchored for this account yet.</p>}
            {receipts && receipts.length > 0 && !opened && (
              <section className="mt-8" aria-labelledby="sealed-to-you">
                <h2 id="sealed-to-you" className="text-2xl font-medium">Receipts sealed to you <span className="num text-muted">({receipts.length})</span></h2>
                <ul className="mt-4 grid gap-4">
                  {[...receipts].reverse().map((h) => (
                    <ReceiptRow key={h} hash={h} busy={busy} onOpen={() => (h.toLowerCase() === wanted ? void openAnchored(h) : navigate(`/disputes/${h}`))} />
                  ))}
                </ul>
              </section>
            )}
            {keyText && !opened && (
              <details className="mt-6">
                <summary className="link cursor-pointer">Or open a receipt file you were given (<code className="font-mono">qoreseal:…</code> text) ›</summary>
                <div className="mt-3">
                  <FileDrop compact label="Choose the receipt file" accept=".txt,text/plain" onFile={(f) => void openFile(f)} />
                </div>
              </details>
            )}
          </>
        )}
      </div>
      {busy && keyText && <ReceiptChecking />}
      {opened && !busy && (
        <>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {receipts && receipts.length > 0 && <Link to="/disputes" className="link" onClick={() => setOpened(undefined)}>‹ All receipts sealed to you</Link>}
          </div>
          <ReceiptView bundle={opened.bundle} report={opened.report} hash={opened.hash} facts={opened.facts} paymentTime={opened.paymentTime} onRetry={opened.hash && receipts?.includes(opened.hash) ? () => void openAnchored(opened.hash) : wanted === opened.hash ? () => void openAnchored(opened.hash) : undefined} />
        </>
      )}
    </main>
  );
}
