import { CircleX, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Hex } from "viem";
import { DemoDataBadge } from "../../ui/Badge";
import { CopyButton } from "../../ui/CopyButton";
import { Disclosure } from "../../ui/Disclosure";
import { formatQor, formatUtc } from "../../ui/format";
import { Hash, shortHash } from "../../ui/Hash";
import { StatusIcon, type StatusKind } from "../../ui/StatusMark";
import { parseMandateText } from "../mandate/mandateText";
import { isDemo } from "../receipt/demo";
import { restBlockUrl, restTxUrl, type PublicFacts } from "../receipt/publicFacts";
import type { BundleEvidence } from "./bundle";
import type { Check, Report } from "./checkBundle";
import { EvidenceTimeline, STEP_TITLES, type TimelineStep } from "./EvidenceTimeline";
import { MandateMeter, bar, type BarValue } from "./MandateMeter";
import { ruleResults } from "./rules";

const worst = (...checks: (Check | undefined)[]): StatusKind => {
  const s = checks.map((c) => c?.status ?? "unknown");
  if (s.includes("fail")) return "fail";
  if (s.includes("unknown")) return "unknown";
  if (s.includes("warn")) return "warn";
  return "pass";
};

/** Shown while the receipt is opened and checked: the shape first, no bar before its check passed. */
export function ReceiptChecking() {
  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-12" role="status">
      <div className="card p-6 sm:p-8 lg:col-span-7">
        <p className="caption">Receipt</p>
        <p className="mt-4 text-2xl font-semibold">Checking…</p>
        <div className="mt-6"><MandateMeter allowed={bar.checking} spent={bar.checking} /></div>
      </div>
      <div className="card p-6 sm:p-8 lg:col-span-5">
        <EvidenceTimeline steps={(Object.keys(STEP_TITLES) as (keyof typeof STEP_TITLES)[]).map((id) => ({ id, title: STEP_TITLES[id], status: "checking" as const, line: "Checking…" }))} />
      </div>
    </div>
  );
}

/** The opened receipt: the verdict, mandate vs actual (K1), the evidence timeline (K3) and the evidence on demand. */
export function ReceiptView({ bundle, report, hash, facts, paymentTime, onRetry }: { bundle: BundleEvidence; report: Report; hash?: Hex; facts?: PublicFacts; paymentTime?: bigint; onRetry?: () => void }) {
  const byId = Object.fromEntries(report.checks.map((c) => [c.id, c])) as Record<string, Check | undefined>;
  const passed = (id: string) => byId[id]?.status === "pass" || byId[id]?.status === "warn";
  let fields: ReturnType<typeof parseMandateText> | undefined;
  try {
    fields = parseMandateText(bundle.mandate.text);
  } catch {
    fields = undefined;
  }
  const verdict = report.verdict;
  const tone = verdict.kind === "within" ? "ok" : verdict.kind === "unverified" ? "warn" : "bad";
  const amount = facts?.order.amount;

  const allowed: BarValue = fields && passed("mandate") ? bar.value(fields.maxAmount) : bar.unverified(byId.mandate?.status === "unknown" ? "Couldn't check" : "Not verified");
  const spent: BarValue = amount !== undefined && passed("order") ? bar.value(amount) : bar.unverified(byId.order?.status === "unknown" ? "Couldn't check" : "Not verified");
  const rules = fields && facts && passed("mandate") && passed("order") ? ruleResults({ fields, shops: bundle.mandate.shops, cart: { shop: facts.order.shop, category: bundle.cart.category, amount: facts.order.amount }, placedAt: facts.order.placedAt }) : undefined;

  const steps: TimelineStep[] = [
    { id: "mandate", title: STEP_TITLES.mandate, status: worst(byId.mandate), line: fields && passed("mandate") ? `Up to ${formatQor(fields.maxAmount)} QOR · ${fields.category} · ${bundle.mandate.shops.length} shop${bundle.mandate.shops.length === 1 ? "" : "s"}` : undefined, detail: byId.mandate?.detail },
    { id: "payment", title: STEP_TITLES.payment, status: worst(byId.payment), line: amount !== undefined && passed("payment") ? `${formatQor(amount)} QOR from the agent to the shop` : undefined, detail: passed("payment") && amount !== undefined ? "With a memo naming this order." : byId.payment?.detail, time: paymentTime && passed("payment") ? formatUtc(paymentTime) : undefined, link: facts ? { href: restTxUrl(facts.order.paymentTx), label: "transaction" } : undefined },
    { id: "order", title: STEP_TITLES.order, status: worst(byId.order, byId.cart), line: byId.order?.detail, detail: byId.cart?.detail, time: facts && passed("order") ? formatUtc(facts.order.placedAt) : undefined },
    { id: "confirmation", title: STEP_TITLES.confirmation, status: worst(byId.confirmation), detail: byId.confirmation?.detail },
    { id: "anchor", title: STEP_TITLES.anchor, status: worst(byId.anchor), line: facts && passed("anchor") ? `Sealed to ${facts.parties.length} parties · anchored in block ${facts.anchoredBlock.toLocaleString("en-US")}` : undefined, detail: facts && passed("anchor") ? `Anchored ${formatUtc(facts.anchoredAt)}.` : byId.anchor?.detail, link: facts ? { href: restBlockUrl(facts.anchoredBlock), label: "block" } : undefined },
  ];
  const receiptLink = hash ? (typeof window === "undefined" ? `/disputes/${hash}` : `${window.location.origin}/disputes/${hash}`) : undefined;

  return (
    <div className="receipt mt-6 grid gap-6 lg:grid-cols-12 lg:items-start">
      <section className="card relative overflow-hidden p-0 lg:col-span-7" aria-labelledby="verdict">
        {/* The paper-receipt edge. */}
        <div aria-hidden className="flex h-3 justify-around border-b border-dashed border-ink bg-mist px-10 sm:px-14">
          {Array.from({ length: 16 }, (_, i) => <span key={i} className="-mt-1.5 size-3 rounded-full border border-ink bg-paper" />)}
        </div>
        <div className="p-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="caption flex flex-wrap items-center gap-2">
              <span>Receipt</span><span>·</span><span>{bundle.cart.category}</span>
              {hash && <><span>·</span><code className="font-mono normal-case" title={hash}>{shortHash(hash)}</code></>}
            </p>
            {facts && isDemo(facts.parties) && <DemoDataBadge />}
          </div>

          <div className={`mt-5 rounded-[20px] border border-ink p-4 sm:p-5 ${tone === "ok" ? "bg-ok-bg" : tone === "bad" ? "bg-bad-bg" : "bg-warn-bg"}`}>
            <p id="verdict" role="status" className={`verdict verdict-${verdict.kind} flex items-start gap-2 text-[22px] leading-snug font-semibold sm:text-2xl`}>
              {tone === "ok" ? <ShieldCheck aria-hidden className="mt-0.5 size-7 shrink-0 text-ok" /> : tone === "bad" ? <CircleX aria-hidden className="mt-0.5 size-7 shrink-0 text-bad" /> : <TriangleAlert aria-hidden className="mt-0.5 size-7 shrink-0 text-warn" />}
              <span>{verdict.message}</span>
            </p>
            <p className="mt-1 pl-9 text-sm">A hint drawn from signed evidence, not a ruling.</p>
            {onRetry && report.checks.some((c) => c.status === "unknown") && <button type="button" className="btn btn-outline mt-3 ml-9 min-h-11 px-4 py-2" onClick={onRetry}>Try again</button>}
          </div>
          {byId.confirmation?.status === "warn" && <p className="mt-3 flex gap-2 text-sm"><TriangleAlert aria-hidden className="size-5 shrink-0 text-warn" /><span><span className="sr-only">Warning: </span>{byId.confirmation.detail}</span></p>}

          <h2 className="caption mt-8 mb-4">Mandate vs actual</h2>
          <MandateMeter allowed={allowed} spent={spent} spentNote={spent.kind === "value" ? "order on chain" : undefined} />

          {rules ? (
            <ul className="mt-6 grid gap-2" aria-label="The mandate's rules">
              {rules.map((r) => {
                const status: StatusKind = r.id === "category" && !passed("cart") ? worst(byId.cart) : r.ok ? "pass" : "fail";
                return (
                  <li key={r.id}>
                    <details className="group rounded-[16px] border border-ink bg-paper">
                      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-[16px] px-3 py-2 [&::-webkit-details-marker]:hidden">
                        <StatusIcon status={status} />
                        <span className="sr-only">{status === "pass" ? "Passed" : status === "fail" ? "Failed" : "Couldn't check"}:</span>
                        <span className="w-20 shrink-0 font-semibold">{r.label}</span>
                        <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">{status === "pass" || status === "fail" ? r.summary : "The cart couldn't be checked."}</span>
                        <span aria-hidden className="text-lg transition-transform group-open:rotate-90">›</span>
                      </summary>
                      <dl className="grid gap-1 border-t border-ink px-3 py-2 text-sm sm:grid-cols-[10rem_1fr]">
                        <dt className="text-muted">The mandate allowed</dt><dd className="[overflow-wrap:anywhere]">{r.allowed}</dd>
                        <dt className="text-muted">The agent did</dt><dd className="font-mono text-[0.92em] [overflow-wrap:anywhere]">{r.actual}</dd>
                        <dt className="text-muted">Source</dt><dd>{r.id === "category" ? "The cart, whose hash the order recorded" : r.id === "shop" || r.id === "amount" ? `The order recorded on chain${facts ? ` (placed ${formatUtc(facts.order.placedAt)})` : ""} and the signed mandate` : "The order's chain time and the signed mandate"}</dd>
                      </dl>
                    </details>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-6 text-sm text-muted">The rule rows appear once the mandate and the order are both verified.</p>
          )}

          <h2 className="caption mt-8 mb-3">What was bought</h2>
          <ul className="grid gap-1">
            {bundle.cart.items.map((i) => (
              <li key={i.name} className="flex items-baseline gap-2">
                <span className="num">{i.quantity} ×</span>
                <span>{i.name}</span>
                <span aria-hidden className="flex-1 border-b border-dotted border-ink" />
                <span className="num font-medium">{formatQor(BigInt(i.quantity) * BigInt(i.unitPrice))} QOR</span>
              </li>
            ))}
            {amount !== undefined && passed("order") && (
              <li className="mt-2 flex items-baseline gap-2 border-t border-ink pt-2 font-semibold">
                <span>Total (order on chain)</span>
                <span aria-hidden className="flex-1" />
                <span className="num">{formatQor(amount)} QOR</span>
              </li>
            )}
          </ul>

          <div className="mt-8 flex flex-wrap gap-3">
            {receiptLink && <CopyButton value={receiptLink} label="Copy receipt link" />}
            {hash && <CopyButton value={hash} label="Copy receipt hash" />}
          </div>
        </div>
      </section>

      <aside className="grid content-start gap-6 lg:col-span-5">
        <div className="card p-5 sm:p-8">
          <EvidenceTimeline steps={steps}>
            <div className="mt-6">
              <Disclosure summary={<>Agent's log · {bundle.actions.length} entries · <span className="font-normal">not signed by the agent</span></>}>
                <ol className="grid list-decimal gap-1 pl-5 text-sm">{bundle.actions.map((a, n) => <li key={n}><code className="font-mono text-xs">{a.step}</code> {a.detail}</li>)}</ol>
              </Disclosure>
            </div>
          </EvidenceTimeline>
        </div>
        <div className="grid gap-3">
          <Disclosure summary="Signed mandate text"><pre className="text-xs break-all whitespace-pre-wrap">{bundle.mandate.text}</pre></Disclosure>
          <Disclosure summary="Shop's confirmation text"><pre className="text-xs break-all whitespace-pre-wrap">{bundle.confirmation.text}</pre></Disclosure>
          <Disclosure summary="Raw evidence (uqor)">
            <ul className="grid gap-1 text-sm">
              {bundle.cart.items.map((i) => <li key={i.name}>{i.quantity} × {i.name}, {i.unitPrice} uqor each</li>)}
              <li>Payment {bundle.payment.amount} uqor, memo <code className="font-mono text-xs">{bundle.payment.memo}</code></li>
              <li>Payment transaction <Hash value={bundle.payment.txHash} /></li>
              <li>Order <Hash value={bundle.orderId} /></li>
            </ul>
          </Disclosure>
        </div>
        <p className="text-sm text-muted">Receipt read on {formatUtc(BigInt(Math.floor(Date.now() / 1000)))}.</p>
      </aside>
    </div>
  );
}
