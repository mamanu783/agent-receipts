import { Bot, FilePenLine, Lock, Store } from "lucide-react";

const STEPS = [
  { who: "Shopper", what: "signs a mandate in QoreX", detail: "What the agent may spend, on what, at which shops and until when.", icon: FilePenLine },
  { who: "Agent", what: "pays and records the order", detail: "It pays the shop in QOR and records the order on chain.", icon: Bot },
  { who: "Shop", what: "confirms with ML-DSA-87", detail: "It checks the payment, then signs; the contract verifies the signature.", icon: Store },
  { who: "Everyone", what: "gets the same sealed receipt", detail: "Sealed to every party, with its hash anchored on chain.", icon: Lock },
];

/** The four steps of a purchase, in the order a receipt's evidence timeline shows them. */
export function HowItWorks() {
  return (
    <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {STEPS.map((s, i) => {
        const Icon = s.icon;
        const dark = i === STEPS.length - 1;
        return (
          <li key={s.who} className={`card-tight relative flex flex-col gap-3 p-5 sm:p-6 ${dark ? "on-dark bg-ink text-paper" : i === 0 ? "bg-lime" : "bg-mist"}`}>
            <div className="flex items-center justify-between">
              <span className={`text-4xl font-medium num ${dark ? "text-lime" : ""}`}>{String(i + 1).padStart(2, "0")}</span>
              <span className={`grid size-11 place-items-center rounded-full border ${dark ? "border-lime text-lime" : "border-ink bg-paper"}`}><Icon aria-hidden className="size-5" /></span>
            </div>
            <p className="text-xl font-medium"><span className={dark ? "rounded-chip bg-lime px-1.5 text-ink" : "rounded-chip bg-paper px-1.5"}>{s.who}</span> {s.what}</p>
            <p className={`text-sm ${dark ? "text-muted-dark" : ""}`}>{s.detail}</p>
          </li>
        );
      })}
    </ol>
  );
}
