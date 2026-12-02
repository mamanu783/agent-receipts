import { parseAddress } from "@qorechain/qoresign";
import { verifyMessageWithChain } from "@qorechain/qoresign/network";
import { useState } from "react";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { detectQorex, signText } from "../../chain/qorex";
import { CHAIN_ID, REST, chainNow } from "../../chain/rest";
import { REGISTRY_ADDRESS } from "../../chain/generated/contracts";
import { AddressFull } from "../../ui/AddressFull";
import { formatQor, formatUtc } from "../../ui/format";
import { Notice } from "../../ui/Notice";
import { mandateText, parseQor, type MandateFile } from "./mandateText";

const HOURS = [1, 6, 24, 72, 168];
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

interface Signed {
  file: MandateFile;
  until: bigint;
}

/** The shopper writes what the agent may spend, reads the exact text, and signs it in QoreX. */
export function MandatePage() {
  const { address, isConnected } = useAccount();
  const [agent, setAgent] = useState("");
  const [max, setMax] = useState("1");
  const [category, setCategory] = useState("groceries");
  const [shops, setShops] = useState("");
  const [hours, setHours] = useState(24);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [signed, setSigned] = useState<Signed>();

  async function sign() {
    setError(undefined);
    setSigned(undefined);
    setBusy(true);
    try {
      if (!REGISTRY_ADDRESS) throw new Error("The receipts contract isn't deployed on this network yet.");
      if (!address) throw new Error("Connect QoreX first.");
      if (!detectQorex().canSignText) throw new Error("QoreX isn't available here, or it is too old to sign messages. Open this page in QoreX on the testnet.");
      if (!ADDRESS.test(agent.trim())) throw new Error("The agent's address must be a 0x address.");
      const shopList = shops.split(/\s+/).filter(Boolean).map((s) => {
        if (!ADDRESS.test(s)) throw new Error(`"${s}" isn't a 0x address.`);
        return s.toLowerCase();
      });
      const now = await chainNow();
      const expiry = now + BigInt(hours) * 3600n;
      const nonce = BigInt(`0x${[...crypto.getRandomValues(new Uint8Array(7))].map((b) => b.toString(16).padStart(2, "0")).join("")}`);
      const text = mandateText({ registry: REGISTRY_ADDRESS, shopper: address, agent: agent.trim().toLowerCase() as Address, maxAmount: parseQor(max), category: category.trim(), shops: shopList, expiry, nonce });
      const shopper = parseAddress(address).bech32;
      const signature = await signText({ chainId: CHAIN_ID, signer: shopper, text });
      // Checked here the way the agent and the dispute centre will check it: both signature layers, against the key on chain.
      const { possessionProven } = await verifyMessageWithChain({ rest: REST, chainId: CHAIN_ID, signer: shopper, data: text, signature }).catch(() => {
        throw new Error("QoreX signed, but the signature doesn't verify against your registered key. Send any transaction from QoreX once so your signing key is registered, then try again.");
      });
      if (!possessionProven) throw new Error("Your signing key has no proof of ownership yet, so this mandate wouldn't be accepted.");
      setSigned({ file: { kind: "agent-receipts-mandate", version: 1, text, signature, shopper, shops: shopList }, until: expiry });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function download() {
    if (!signed) return;
    const url = URL.createObjectURL(new Blob([`${JSON.stringify(signed.file, null, 2)}\n`], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "mandate.json" });
    a.click();
    URL.revokeObjectURL(url);
  }

  const maxLabel = (() => { try { return formatQor(parseQor(max)); } catch { return undefined; } })();
  return (
    <main className="page">
      <h1>Give your agent a mandate</h1>
      <p>A mandate says what your agent may spend, on what, and where. You sign it in QoreX with your quantum-safe key, and hand the file to the agent. Anyone can later check that you signed it.</p>
      {!isConnected && <Notice tone="info">Connect QoreX to sign a mandate.</Notice>}
      {isConnected && address && <p><AddressFull address={parseAddress(address).bech32} label="You" /></p>}
      <form className="form" onSubmit={(e) => { e.preventDefault(); void sign(); }}>
        <label>The agent's address (0x)<input value={agent} onChange={(e) => setAgent(e.target.value)} placeholder="0x…" spellCheck={false} /></label>
        <label>Most it may spend, in QOR<input value={max} onChange={(e) => setMax(e.target.value)} inputMode="decimal" /></label>
        <label>Category<input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
        <label>Approved shops (0x addresses, one per line)<textarea rows={3} value={shops} onChange={(e) => setShops(e.target.value)} spellCheck={false} /></label>
        <label>Valid for
          <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
            {HOURS.map((h) => <option key={h} value={h}>{h < 24 ? `${h} hour${h > 1 ? "s" : ""}` : `${h / 24} day${h > 24 ? "s" : ""}`}</option>)}
          </select>
        </label>
        <p className="muted">{maxLabel ? `Up to ${maxLabel} QOR on "${category}" at the shops above.` : "Enter an amount in QOR."}</p>
        <button type="submit" disabled={busy || !isConnected}>{busy ? "Waiting for QoreX…" : "Sign in QoreX"}</button>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
      {signed && (
        <Notice tone="success" title="Mandate signed and checked">
          <p>It is valid until {formatUtc(signed.until)} and verifies against your registered key.</p>
          <pre className="text">{signed.file.text}</pre>
          <button type="button" onClick={download}>Download mandate.json</button>
          <p className="muted">Give this file to your agent. It holds no secret.</p>
          <p className="muted">Agent: <code>{parseAddress(agent.trim()).hex}</code></p>
        </Notice>
      )}
    </main>
  );
}
