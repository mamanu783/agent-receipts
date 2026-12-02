import { parseAddress } from "@qorechain/qoresign";
import { FileKey } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { Hex } from "viem";
import { Unreachable } from "../../chain/rest";
import { DemoDataBadge } from "../../ui/Badge";
import { CopyButton } from "../../ui/CopyButton";
import { formatQor, formatUtc } from "../../ui/format";
import { Hash } from "../../ui/Hash";
import { Notice } from "../../ui/Notice";
import { TryAgain } from "../../ui/TryAgain";
import { EvidenceTimeline, STEP_TITLES, type TimelineStep } from "../disputes/EvidenceTimeline";
import { MandateMeter, bar } from "../disputes/MandateMeter";
import { isDemo, roleOf } from "./demo";
import { isBundleHash, paymentProblem, readPaymentWithTime, restBlockUrl, restTxUrl, type PublicFacts } from "./publicFacts";
import { SealedCopies } from "./SealedCopies";
import { usePublicReceipt } from "./usePublicReceipt";

type PaymentView = { status: "checking" } | { status: "pass"; time?: bigint } | { status: "fail" | "unknown"; why: string };

function usePaymentCheck(facts: PublicFacts | undefined): PaymentView {
  const [view, setView] = useState<PaymentView>({ status: "checking" });
  useEffect(() => {
    if (!facts) return;
    let live = true;
    setView({ status: "checking" });
    readPaymentWithTime(facts.order.paymentTx)
      .then((p) => {
        if (!live) return;
        const problem = paymentProblem(p, facts);
        setView(problem ? { status: "fail", why: problem } : { status: "pass", time: p.time });
      })
      .catch((e) => live && setView(e instanceof Unreachable ? { status: "unknown", why: "The testnet isn't answering, so this couldn't be checked. Try again in a moment." } : { status: "fail", why: e instanceof Error ? e.message : "The payment's transaction could not be read." }));
    return () => { live = false; };
  }, [facts]);
  return view;
}

/** What anyone can verify about a receipt without a key file: public chain facts only; the contents stay sealed. */
export function PublicReceipt() {
  const { bundleHash = "" } = useParams();
  const valid = isBundleHash(bundleHash);
  const hash = (valid ? bundleHash.toLowerCase() : undefined) as Hex | undefined;
  const { result, ciphertext, retry, deployed } = usePublicReceipt(hash);
  const facts = result.state === "ok" ? result.facts : undefined;
  const payment = usePaymentCheck(facts);

  if (!valid) {
    return (
      <main className="page-narrow py-12">
        <h1 className="text-3xl font-medium">Receipt</h1>
        <Notice tone="error">That isn't a receipt hash.</Notice>
        <Link to="/" className="link">Go to the start</Link>
      </main>
    );
  }

  const link = typeof window === "undefined" ? `/r/${hash}` : `${window.location.origin}/r/${hash}`;
  const steps: TimelineStep[] = facts
    ? [
        { id: "mandate", title: STEP_TITLES.mandate, status: "sealed", line: "The mandate is sealed. Open with a party's key file to compare." },
        {
          id: "payment",
          title: STEP_TITLES.payment,
          status: payment.status,
          line: payment.status === "pass" ? `${formatQor(facts.order.amount)} QOR from the agent to the shop, with a memo naming this order.` : payment.status === "checking" ? "Checking the payment on chain…" : payment.why,
          time: payment.status === "pass" && payment.time ? formatUtc(payment.time) : undefined,
          link: { href: restTxUrl(facts.order.paymentTx), label: "transaction" },
        },
        { id: "order", title: STEP_TITLES.order, status: "pass", line: `${formatQor(facts.order.amount)} QOR at the shop, recorded by the registry.`, time: formatUtc(facts.order.placedAt) },
        { id: "confirmation", title: STEP_TITLES.confirmation, status: facts.order.confirmed ? "pass" : "fail", line: facts.order.confirmed ? "The contract marked the order confirmed after checking the shop's ML-DSA-87 signature." : "The shop never confirmed this order on chain." },
        { id: "anchor", title: STEP_TITLES.anchor, status: "pass", line: `Sealed to ${facts.parties.length} parties · anchored in block ${facts.anchoredBlock.toLocaleString("en-US")}.`, time: formatUtc(facts.anchoredAt), link: { href: restBlockUrl(facts.anchoredBlock), label: "block" } },
      ]
    : [];

  return (
    <main className="page py-8 lg:py-12">
      <div className="flex flex-wrap items-center gap-3">
        <span className="caption">Receipt</span>
        {facts && isDemo(facts.parties) && <DemoDataBadge />}
      </div>
      <h1 className="mt-2 text-3xl font-medium sm:text-[40px] sm:leading-tight">What anyone can <span className="hl">check</span> about this receipt</h1>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Hash value={hash as string} />
        <CopyButton value={hash as string} label="Copy hash" />
        <CopyButton value={link} label="Copy receipt link" />
      </div>
      <p className="mt-4 max-w-3xl text-lg">These facts are public on the QoreChain testnet and are read live. The receipt itself (the mandate, the cart, the agent's log and the shop's confirmation) is sealed to its parties.</p>

      {!deployed && <Notice tone="warning" title="Not deployed yet">The receipts contract isn't deployed on this network yet.</Notice>}
      {result.state === "unreachable" && <TryAgain onRetry={retry} />}
      {result.state === "missing" && <Notice tone="neutral">This receipt isn't anchored on chain.</Notice>}
      {result.state === "error" && <Notice tone="error">{result.message}</Notice>}

      {(result.state === "loading" || facts) && (
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          <div className="grid content-start gap-6 lg:col-span-7">
            <section className="card bg-mist p-5 sm:p-8" aria-label="Sealed copies">
              <SealedCopies bundleHash={hash as string} parties={facts?.parties} ciphertext={ciphertext} state={facts ? "ok" : "loading"} />
            </section>
            <section className="card p-5 sm:p-8" aria-labelledby="meter-title">
              <h2 id="meter-title" className="caption mb-5">Mandate vs actual · public half</h2>
              <MandateMeter allowed={bar.sealed} spent={facts ? bar.value(facts.order.amount) : bar.checking} spentNote={facts ? "on chain" : undefined} />
              <p className="mt-5 text-sm">The mandate is sealed. Open with a party's key file to compare.</p>
            </section>
            {facts && (
              <section className="card-tight grid gap-3 p-5 text-sm sm:p-6" aria-labelledby="order-title">
                <h2 id="order-title" className="caption">The order on chain</h2>
                <div><span className="text-muted">Order </span><Hash value={facts.orderId} /></div>
                <div><span className="text-muted">Shop </span><Hash value={parseAddress(facts.order.shop).bech32} /></div>
                <div><span className="text-muted">Agent </span><Hash value={parseAddress(facts.order.agent).bech32} /></div>
                <div>
                  <span className="text-muted">Sealed to </span>
                  <ul className="mt-1 grid gap-1">{facts.parties.map((p, i) => <li key={p}><span className="font-medium">{roleOf(p, i)}</span> <Hash value={parseAddress(p).bech32} /></li>)}</ul>
                </div>
              </section>
            )}
          </div>
          <aside className="lg:col-span-5">
            <div className="card p-5 sm:p-8">
              {facts ? <EvidenceTimeline steps={steps} caption="read live from QoreChain testnet" /> : <p className="text-muted" role="status">Checking the testnet…</p>}
              <div className="mt-8 rounded-[20px] border border-ink bg-mist p-4">
                <p className="font-semibold">Are you one of its parties?</p>
                <p className="mt-1 text-sm">Your key file opens the sealed receipt here on your device and runs every check, including the mandate.</p>
                <Link to={`/disputes/${hash}`} className="btn btn-primary mt-4 w-full"><FileKey aria-hidden className="size-5" />Open with your key file</Link>
              </div>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
