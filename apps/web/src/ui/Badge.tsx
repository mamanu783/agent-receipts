import { FlaskConical } from "lucide-react";

/** On every page: this is the testnet, with test money and demo accounts. */
export function TestnetBadge({ short = false }: { short?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-chip border border-ink bg-lime px-2 py-1 text-xs font-bold tracking-[0.06em] text-ink uppercase" title="Test money and demo accounts on QoreChain testnet.">
      <FlaskConical aria-hidden className="size-3.5" />
      {short ? "Demo" : "Testnet demo"}
      <span className="sr-only">: test money and demo accounts on QoreChain testnet.</span>
    </span>
  );
}

/** On a receipt whose parties are the demo accounts. */
export function DemoDataBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-chip border border-ink bg-ink px-2 py-1 text-xs font-bold tracking-[0.06em] text-lime uppercase">
      <FlaskConical aria-hidden className="size-3.5" />
      Demo data
    </span>
  );
}
