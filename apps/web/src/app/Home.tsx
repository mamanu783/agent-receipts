import { ArrowRight, ArrowUpRight, CircleCheck, CircleX, Landmark, Lock, Store, UserRound } from "lucide-react";
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { MandateMeter, bar } from "../features/disputes/MandateMeter";
import { DEMO_MANDATE_MAX, DEMO_RECEIPTS } from "../features/receipt/demo";
import { SealedCopies } from "../features/receipt/SealedCopies";
import { usePublicReceipt } from "../features/receipt/usePublicReceipt";
import { formatQor } from "../ui/format";
import { HowItWorks } from "./landing/HowItWorks";
import { LiveProof } from "./landing/LiveProof";

const FIRST = DEMO_RECEIPTS[0];

const PROBLEMS = [
  { text: "Agentic commerce is being deployed without the dispute frameworks it needs after a purchase.", href: "https://thepaypers.com/fraud-and-fincrime/news/chargebacks911-warns-of-dispute-risk-gap-in-agentic-payments" },
  { text: "Liability between merchant, issuer and agent platform is still largely unresolved.", href: "https://worldpay.com/insights/articles/agentic-commerce-liability-is-still-being-written" },
  { text: "Merchants will need evidence that the agent operated within the user's mandate.", href: "https://checkout.com/blog/chargebacks-in-agentic-commerce-how-merchants-can-stay-ahead" },
];

function SectionTitle({ children, id, lead }: { children: string; id?: string; lead?: string }) {
  return (
    <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-center md:gap-10">
      <h2 id={id} className="scroll-mt-24 self-start text-3xl font-medium sm:text-[40px] sm:leading-tight"><span className="hl">{children}</span></h2>
      {lead && <p className="max-w-xl text-lg">{lead}</p>}
    </div>
  );
}

export function Home() {
  const { hash } = useLocation();
  const { result, ciphertext, retry } = usePublicReceipt(FIRST.hash);

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  return (
    <main>
      {/* S1 + S2: proof before promise, then the idea and one button. */}
      <section className="page pt-8 pb-16 lg:pt-12 lg:pb-24">
        <LiveProof result={result} onRetry={retry} />
        <div className="mt-8 grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <h1 className="text-[2.35rem] leading-[1.08] font-medium tracking-tight sm:text-5xl lg:text-[60px]">
              Prove what you <span className="hl">allowed</span>, and what your agent <span className="hl">did</span>.
            </h1>
            <p className="mt-6 max-w-xl text-lg sm:text-xl">When an AI agent buys something, every party gets the same sealed, tamper-proof receipt, so disputes are settled with evidence.</p>
            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
              <Link to={`/r/${FIRST.hash}`} className="btn btn-primary w-full px-8 py-4 text-lg sm:w-auto">
                See a real receipt <ArrowRight aria-hidden className="size-5" />
              </Link>
              <Link to="/disputes" className="link self-center text-base sm:self-auto">Open yours with a key file ›</Link>
            </div>
            <p className="mt-4 text-sm text-muted">No wallet or key file needed to look.</p>
          </div>
          <div className="lg:col-span-6">
            <div className="card bg-mist p-5 sm:p-8">
              <SealedCopies bundleHash={FIRST.hash} parties={result.state === "ok" ? result.facts.parties : undefined} ciphertext={ciphertext} state={result.state === "ok" ? "ok" : result.state === "loading" ? "loading" : result.state === "missing" ? "missing" : "unreachable"} />
            </div>
          </div>
        </div>
      </section>

      {/* S3: the problem, short and sourced. */}
      <section className="page pb-16 lg:pb-24" aria-labelledby="problem">
        <SectionTitle id="problem">Agents are buying</SectionTitle>
        <div className="on-dark card grid gap-6 bg-ink p-6 text-paper sm:p-10 md:grid-cols-[1fr_2fr] md:gap-10">
          <p className="text-2xl font-medium sm:text-3xl">Disputes have <span className="text-lime">no rules</span> yet.</p>
          <ul className="grid gap-4">
            {PROBLEMS.map((p) => (
              <li key={p.href} className="flex gap-3 border-b border-panel pb-4 last:border-0 last:pb-0">
                <span aria-hidden className="mt-2 size-2.5 shrink-0 rounded-full bg-lime" />
                <span>
                  {p.text}{" "}
                  <a href={p.href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-lime underline underline-offset-4">
                    Source<ArrowUpRight aria-hidden className="size-4" /><span className="sr-only">(opens in a new tab)</span>
                  </a>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* S4: how it works, the evidence timeline in miniature. */}
      <section className="page pb-16 lg:pb-24" aria-labelledby="how-it-works">
        <SectionTitle id="how-it-works" lead="Four steps, and every one of them leaves evidence on chain. A receipt shows them in the same order.">How it works</SectionTitle>
        <HowItWorks />
      </section>

      {/* S5: the payoff, two mandate-vs-actual cards. */}
      <section className="page pb-16 lg:pb-24" aria-labelledby="dispute">
        <SectionTitle id="dispute" lead="A party opens the receipt with their key file. Every signature, the payment and the anchor are checked against the chain, then the receipt shows what was allowed next to what was spent.">When there's a dispute</SectionTitle>
        <div className="grid gap-6 lg:grid-cols-2">
          {DEMO_RECEIPTS.map((r) => {
            const over = r.amount > DEMO_MANDATE_MAX;
            return (
              <article key={r.hash} className={`card p-6 sm:p-8 ${over ? "bg-paper" : "bg-mist"}`}>
                <div className="caption mb-4 flex flex-wrap items-center justify-between gap-2">
                  <span>{over ? "Over the mandate" : "Within the mandate"}</span>
                  <span className="rounded-chip border border-ink bg-ink px-2 py-0.5 text-lime">Example</span>
                </div>
                <MandateMeter allowed={bar.value(DEMO_MANDATE_MAX)} spent={bar.value(r.amount)} animate={false} />
                <p className={`mt-6 flex items-start gap-2 text-xl font-semibold ${over ? "text-bad" : "text-ok"}`}>
                  {over ? <CircleX aria-hidden className="mt-1 size-6 shrink-0" /> : <CircleCheck aria-hidden className="mt-1 size-6 shrink-0" />}
                  {over ? `The agent exceeded the mandate by ${formatQor(r.amount - DEMO_MANDATE_MAX)} QOR.` : "The agent stayed within the mandate."}
                </p>
                <Link to={`/r/${r.hash}`} className="link mt-4 inline-block text-sm">See this receipt on chain ›</Link>
              </article>
            );
          })}
        </div>
        <p className="mt-6 text-sm text-muted">Example from the two demo receipts. Open them with a party's key file. The order amounts are public on chain; the 1 QOR maximum is sealed inside the mandate.</p>
      </section>

      {/* S6: what is sealed and what is public, and the post-quantum proof. */}
      <section className="page pb-16 lg:pb-24" aria-labelledby="sealed-public">
        <SectionTitle id="sealed-public">What's sealed, what's public</SectionTitle>
        <div className="grid gap-6 md:grid-cols-2">
          <div className="on-dark card bg-ink p-6 text-paper sm:p-8">
            <h3 className="flex items-center gap-2 text-2xl font-medium"><Lock aria-hidden className="size-6 text-lime" />Sealed to the parties</h3>
            <p className="mt-4 text-muted-dark">Only the shopper, the shop and the payment provider can open these, on their own device.</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {["mandate", "cart", "agent's log", "shop's confirmation", "payment details"].map((x) => <li key={x} className="rounded-chip bg-lime px-2 py-0.5 text-ink">{x}</li>)}
            </ul>
          </div>
          <div className="card bg-paper p-6 sm:p-8">
            <h3 className="text-2xl font-medium">Public on chain</h3>
            <p className="mt-4">Anyone can check these, without a key file.</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {["that a receipt exists", "who it's sealed to", "its size", "the order amount", "the hashes"].map((x) => <li key={x} className="rounded-chip border border-ink bg-mist px-2 py-0.5">{x}</li>)}
            </ul>
          </div>
        </div>
        <p className="mt-6 max-w-3xl">Receipts are sealed with <strong>ML-KEM-1024 + X25519</strong> and opened on your device. The mandate and the shop's confirmation are signed with <strong>ML-DSA-87</strong>; the contract checks the shop's signature on chain with the <code className="rounded-chip bg-mist px-1">pqcVerify</code> precompile.</p>
      </section>

      {/* S7: one entry point per role. */}
      <section className="page" aria-labelledby="roles">
        <h2 id="roles" className="sr-only">Start as a party</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { to: "/mandate", label: "I'm a shopper", text: "Give your agent a mandate.", icon: <UserRound aria-hidden className="size-6" /> },
            { to: "/shop", label: "I'm a shop", text: "Register once, then confirm paid orders.", icon: <Store aria-hidden className="size-6" /> },
            { to: "/disputes", label: "I'm a payment provider", text: "Open the receipts sealed to you.", icon: <Landmark aria-hidden className="size-6" /> },
          ].map((r) => (
            <Link key={r.to + r.label} to={r.to} className="card-tight group flex items-center justify-between gap-4 p-5 hover:bg-lime">
              <span className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full border border-ink bg-mist group-hover:bg-paper">{r.icon}</span>
                <span><span className="block text-lg font-semibold">{r.label}</span><span className="text-sm">{r.text}</span></span>
              </span>
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-lime"><ArrowUpRight aria-hidden className="size-5" /></span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
