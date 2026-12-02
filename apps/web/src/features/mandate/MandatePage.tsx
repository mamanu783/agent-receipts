import { parseAddress } from "@qorechain/qoresign";
import { verifyMessageWithChain } from "@qorechain/qoresign/network";
import { ArrowLeft, Download, FilePenLine, Plus, ShieldCheck, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Address } from "viem";
import { useAccount } from "wagmi";
import { detectQorex, signText } from "../../chain/qorex";
import { CHAIN_ID, REST, chainNow } from "../../chain/rest";
import { REGISTRY_ADDRESS } from "../../chain/generated/contracts";
import { AddressFull } from "../../ui/AddressFull";
import { Disclosure } from "../../ui/Disclosure";
import { formatQor, formatUtc } from "../../ui/format";
import { Notice } from "../../ui/Notice";
import { WalletButton } from "../../ui/WalletButton";
import { MandateMeter, bar } from "../disputes/MandateMeter";
import { CATEGORY, mandateText, parseQor, type MandateFile } from "./mandateText";

const HOURS = [1, 6, 24, 72, 168];
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const hoursLabel = (h: number) => (h < 24 ? `${h} hour${h > 1 ? "s" : ""}` : `${h / 24} day${h > 24 ? "s" : ""}`);

interface Signed {
  file: MandateFile;
  until: bigint;
}

type FieldErrors = Partial<Record<"agent" | "max" | "category" | "shops", string>>;

/** Checks the form with the same sentences the signing step uses, so a mistake shows under its own field. */
export function checkMandateForm(f: { agent: string; max: string; category: string; shops: readonly string[] }): FieldErrors {
  const errors: FieldErrors = {};
  if (!ADDRESS.test(f.agent.trim())) errors.agent = "The agent's address must be a 0x address.";
  try {
    parseQor(f.max);
  } catch (e) {
    errors.max = (e as Error).message;
  }
  if (!CATEGORY.test(f.category.trim())) errors.category = "The category can use lowercase letters, numbers and dashes, up to 32 characters.";
  if (f.shops.length === 0) errors.shops = "Add at least one approved shop.";
  return errors;
}

/** The shopper writes what the agent may spend, reviews it, and signs the exact text in QoreX. */
export function MandatePage() {
  const { address, isConnected } = useAccount();
  const [agent, setAgent] = useState("");
  const [max, setMax] = useState("1");
  const [category, setCategory] = useState("groceries");
  const [shops, setShops] = useState<string[]>([]);
  const [shopInput, setShopInput] = useState("");
  const [hours, setHours] = useState(24);
  const [step, setStep] = useState<"write" | "review">("write");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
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
      const shopList = shops.map((s) => {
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

  function addShops(text: string) {
    const parts = text.split(/[\s,]+/).filter(Boolean);
    if (parts.length === 0) return;
    const bad = parts.find((s) => !ADDRESS.test(s));
    if (bad) return setFieldErrors((f) => ({ ...f, shops: `"${bad}" isn't a 0x address.` }));
    setShops((list) => [...new Set([...list, ...parts.map((s) => s.toLowerCase())])]);
    setShopInput("");
    setFieldErrors((f) => ({ ...f, shops: undefined }));
  }

  function review() {
    const pending = shopInput.trim() ? [...shops, ...shopInput.split(/[\s,]+/).filter(Boolean)] : shops;
    if (shopInput.trim()) addShops(shopInput);
    const errors = checkMandateForm({ agent, max, category, shops: pending });
    if (shopInput.trim() && pending.some((s) => !ADDRESS.test(s))) errors.shops = `"${pending.find((s) => !ADDRESS.test(s))}" isn't a 0x address.`;
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) return;
    setError(undefined);
    setStep("review");
  }

  const maxUqor = (() => { try { return parseQor(max); } catch { return undefined; } })();
  const maxLabel = maxUqor !== undefined ? formatQor(maxUqor) : undefined;
  const shopCount = shops.length;
  const aboutUntil = formatUtc(BigInt(Math.floor(Date.now() / 1000) + hours * 3600));

  if (signed) {
    return (
      <main className="page-narrow py-8 lg:py-12">
        <section className="card overflow-hidden" aria-labelledby="signed-title">
          <div className="on-dark flex items-center gap-3 bg-ink p-5 text-paper sm:p-8">
            <span className="grid size-14 shrink-0 place-items-center rounded-full border-2 border-lime bg-lime text-ink"><ShieldCheck aria-hidden className="size-8" /></span>
            <div role="status">
              <h1 id="signed-title" className="text-2xl font-medium sm:text-3xl">Mandate signed and checked</h1>
              <p className="text-muted-dark">It is valid until {formatUtc(signed.until)} and verifies against your registered key.</p>
            </div>
          </div>
          <div className="grid gap-4 p-5 sm:p-8">
            <p className="text-lg">Up to <span className="hl font-semibold">{maxLabel} QOR</span> on <span className="hl font-semibold">{category}</span> at <span className="hl font-semibold">{shopCount} shop{shopCount === 1 ? "" : "s"}</span>.</p>
            <p className="text-sm">Agent: <code className="font-mono">{parseAddress(agent.trim()).hex}</code></p>
            <button type="button" className="btn btn-primary w-full sm:w-auto sm:self-start" onClick={download}><Download aria-hidden className="size-5" />Download mandate.json</button>
            <p className="text-sm text-muted">Give this file to your agent. It holds no secret.</p>
            <Disclosure summary="Show the signed text"><pre className="text-xs break-all whitespace-pre-wrap">{signed.file.text}</pre></Disclosure>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="page-narrow py-8 lg:py-12">
      <h1 className="text-3xl font-medium sm:text-[40px] sm:leading-tight">Give your agent a <span className="hl">mandate</span></h1>
      <p className="mt-4 text-lg">A mandate says what your agent may spend, on what, and where. You sign it in QoreX with your quantum-safe key, and hand the file to the agent. Anyone can later check that you signed it.</p>
      {!isConnected && <Notice tone="info">Connect QoreX to sign a mandate.</Notice>}
      {isConnected && address && <p className="mt-4"><AddressFull address={parseAddress(address).bech32} label="You" /></p>}

      {step === "write" && (
        <form className="mt-6 grid gap-6" noValidate onSubmit={(e) => { e.preventDefault(); review(); }}>
          <fieldset className="card grid gap-5 p-5 sm:p-8">
            <legend className="caption float-left mb-1 w-full">Step 1 of 2 · Write</legend>
            <Field label="Agent's address" hint="The 0x address of your agent's own account." error={fieldErrors.agent} id="agent">
              <input id="agent" className="field font-mono" value={agent} onChange={(e) => setAgent(e.target.value)} placeholder="0x…" spellCheck={false} autoComplete="off" aria-invalid={Boolean(fieldErrors.agent)} aria-describedby="agent-note" />
            </Field>
            <Field label="Most it may spend" error={fieldErrors.max} id="max">
              <div className="flex items-center gap-3">
                <input id="max" className="field num max-w-48" value={max} onChange={(e) => setMax(e.target.value)} inputMode="decimal" aria-invalid={Boolean(fieldErrors.max)} aria-describedby="max-note" />
                <span className="font-semibold">QOR</span>
              </div>
            </Field>
            <Field label="Category" hint="Lowercase letters, numbers and dashes." error={fieldErrors.category} id="category">
              <input id="category" className="field max-w-72" value={category} onChange={(e) => setCategory(e.target.value)} spellCheck={false} aria-invalid={Boolean(fieldErrors.category)} aria-describedby="category-note" />
            </Field>
            <Field label="Approved shops" hint="One 0x address at a time; paste several to add them all." error={fieldErrors.shops} id="shop-input">
              {shops.length > 0 && (
                <ul className="mb-3 flex flex-wrap gap-2" aria-label="Approved shops">
                  {shops.map((s) => (
                    <li key={s} className="inline-flex max-w-full items-center gap-1 rounded-chip border border-ink bg-lime py-1 pr-1 pl-2">
                      <code className="font-mono text-xs [overflow-wrap:anywhere]">{s}</code>
                      <button type="button" className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-paper" onClick={() => setShops((l) => l.filter((x) => x !== s))}>
                        <X aria-hidden className="size-4" /><span className="sr-only">Remove {s}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input id="shop-input" className="field font-mono" value={shopInput} onChange={(e) => setShopInput(e.target.value)} onBlur={() => shopInput.trim() && addShops(shopInput)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addShops(shopInput); } }} placeholder="0x…" spellCheck={false} autoComplete="off" aria-invalid={Boolean(fieldErrors.shops)} aria-describedby="shop-input-note" />
                <button type="button" className="btn btn-outline shrink-0" onClick={() => addShops(shopInput)}><Plus aria-hidden className="size-5" />Add shop</button>
              </div>
            </Field>
            <fieldset>
              <legend className="label mb-2">Valid for</legend>
              <div className="flex flex-wrap gap-2">
                {HOURS.map((h) => (
                  <label key={h} className="cursor-pointer">
                    <input type="radio" name="hours" value={h} checked={hours === h} onChange={() => setHours(h)} className="peer sr-only" />
                    <span className="inline-flex min-h-11 items-center rounded-control border border-ink bg-paper px-4 py-2 peer-checked:bg-ink peer-checked:text-lime peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ink">{hoursLabel(h)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </fieldset>

          <section className="card-tight bg-mist p-5 sm:p-6" aria-labelledby="glance">
            <h2 id="glance" className="caption mb-4">In a glance</h2>
            <MandateMeter allowed={maxUqor !== undefined ? bar.value(maxUqor) : bar.unverified("Enter an amount")} animate={false} />
            <p className="mt-4" aria-live="polite">{maxLabel ? `Up to ${maxLabel} QOR on "${category}" at ${shopCount} shop${shopCount === 1 ? "" : "s"}, for ${hoursLabel(hours)} from signing.` : "Enter an amount in QOR."}</p>
          </section>

          <button type="submit" className="btn btn-primary w-full sm:w-auto sm:self-start"><FilePenLine aria-hidden className="size-5" />Review and sign</button>
        </form>
      )}

      {step === "review" && (
        <section className="mt-6 grid gap-6" aria-labelledby="review-title">
          <div className="card p-5 sm:p-8">
            <p className="caption">Step 2 of 2 · Review</p>
            <h2 id="review-title" className="mt-2 text-2xl font-medium">Check what you're allowing</h2>
            <p className="mt-4 text-lg leading-relaxed">
              Your agent <AddressFull address={parseAddress(agent.trim()).hex} /> may spend up to <span className="hl font-semibold">{maxLabel} QOR</span> on <span className="hl font-semibold">"{category.trim()}"</span> at {shopCount === 1 ? "this shop" : "these shops"}:
            </p>
            <ul className="mt-3 grid gap-1">{shops.map((s) => <li key={s}><AddressFull address={s} /></li>)}</ul>
            <p className="mt-4">until about <strong>{aboutUntil}</strong> (set from the chain's time when you sign).</p>
            <p className="mt-2 text-sm text-muted">QoreX will show you this exact text.</p>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <button type="button" className="btn btn-outline" onClick={() => setStep("write")} disabled={busy}><ArrowLeft aria-hidden className="size-5" />Back</button>
            {isConnected ? (
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void sign()}>{busy ? "Waiting for QoreX…" : "Sign in QoreX"}</button>
            ) : (
              <WalletButton filled />
            )}
          </div>
        </section>
      )}
    </main>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="label">{label}</label>
      {children}
      <p id={`${id}-note`} className={`text-sm ${error ? "font-medium text-bad" : "text-muted"}`} role={error ? "alert" : undefined}>{error ?? hint}</p>
    </div>
  );
}
