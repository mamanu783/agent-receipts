import { useState } from "react";
import { keccak256, type Address, type Hex } from "viem";
import { parseAddress } from "@qorechain/qoresign";
import { parseKeyFile } from "../../chain/keyFile";
import { useRegistry } from "../../chain/useRegistry";
import { Unreachable } from "../../chain/rest";
import { AddressFull } from "../../ui/AddressFull";
import { Notice } from "../../ui/Notice";
import { TryAgain } from "../../ui/TryAgain";
import { parseBundle, type BundleEvidence } from "./bundle";
import { checkBundle, type Report } from "./checkBundle";
import { MAX_KEY_FILE_BYTES, MAX_SEALED_BYTES, listReceipts, openSealed, readSealed, type ListClient } from "./openReceipt";
import { ReceiptView } from "./ReceiptView";

interface Opened {
  bundle: BundleEvidence;
  report: Report;
  hash: Hex;
}

/** Any party loads their key file and opens the receipts sealed to them; every check runs against the chain. */
export function DisputeCentre() {
  const { registry, client } = useRegistry();
  const [keyText, setKeyText] = useState<string>();
  const [account, setAccount] = useState<string>();
  const [receipts, setReceipts] = useState<Hex[]>();
  const [opened, setOpened] = useState<Opened>();
  const [error, setError] = useState<string>();
  const [unreachable, setUnreachable] = useState(false);
  const [busy, setBusy] = useState(false);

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
    setOpened({ bundle, report, hash });
  };

  const openAnchored = (hash: Hex) => run(async () => show(await readSealed(client as unknown as ListClient, registry as Address, hash), hash));
  async function openFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_SEALED_BYTES * 2) return setError("That file is too large to be a sealed receipt.");
    const text = await file.text();
    await run(async () => show(text));
  }

  return (
    <main className="page">
      <h1>Dispute centre</h1>
      <p>Open a receipt that was sealed to you. Your key file is read here on your device and never uploaded. Every signature, the payment and the anchor are checked against the chain.</p>
      {!registry && <Notice tone="warning" title="Not deployed yet">The receipts contract isn't deployed on this network yet.</Notice>}
      {registry && (
        <>
          <label className="file"><span>Your key file (<code>.sealkey.json</code>)</span><input type="file" accept=".json,application/json" onChange={(e) => void loadKey(e.target.files?.[0])} /></label>
          {account && <p><AddressFull address={account} label="Key file for" /></p>}
          {error && <Notice tone="error">{error}</Notice>}
          {unreachable && <TryAgain onRetry={() => keyText && void run(async () => setReceipts(await listReceipts(client as unknown as ListClient, registry, parseAddress(account as string).hex as Address)))} />}
          {receipts && receipts.length === 0 && <p className="muted">No receipt has been anchored for this account yet.</p>}
          {receipts && receipts.length > 0 && (
            <>
              <h2>Receipts sealed to you</h2>
              <ul className="orders">
                {[...receipts].reverse().map((h) => (
                  <li key={h} className="order"><code>{h}</code> <button type="button" disabled={busy} onClick={() => void openAnchored(h)}>Open and check</button></li>
                ))}
              </ul>
            </>
          )}
          {keyText && (
            <label className="file"><span>Or open a receipt file you were given (<code>qoreseal:…</code> text)</span><input type="file" accept=".txt,text/plain" onChange={(e) => void openFile(e.target.files?.[0])} /></label>
          )}
          {busy && <p className="muted">Checking…</p>}
          {opened && <ReceiptView bundle={opened.bundle} report={opened.report} />}
        </>
      )}
    </main>
  );
}
