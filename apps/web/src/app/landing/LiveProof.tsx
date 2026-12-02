import { ArrowUpRight } from "lucide-react";
import type { PublicState } from "../../features/receipt/usePublicReceipt";
import { restBlockUrl } from "../../features/receipt/publicFacts";

/** One live, checkable fact above the headline, read from the chain; never a made-up number. */
export function LiveProof({ result, onRetry }: { result: PublicState; onRetry: () => void }) {
  const base = "inline-flex max-w-full items-start gap-2 rounded-[18px] border border-ink px-4 py-2 text-sm sm:items-center sm:rounded-full";
  if (result.state === "ok") {
    return (
      <p className={`${base} bg-paper`} role="status">
        <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full border border-ink bg-lime sm:mt-0" />
        <span>Live on QoreChain testnet · demo receipt anchored in block <strong className="num">{result.facts.anchoredBlock.toLocaleString("en-US")}</strong>{" "}
        <a href={restBlockUrl(result.facts.anchoredBlock)} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 font-medium underline decoration-lime decoration-2 underline-offset-4">
          check <ArrowUpRight aria-hidden className="size-4" /><span className="sr-only">the block on the testnet (opens in a new tab)</span>
        </a></span>
      </p>
    );
  }
  if (result.state === "loading") return <p className={`${base} bg-mist`} role="status"><span aria-hidden className="size-2.5 rounded-full border border-dashed border-ink" />Checking the testnet…</p>;
  return (
    <p className={`${base} bg-mist`} role="status">
      Couldn't reach the testnet just now.
      <button type="button" onClick={onRetry} className="font-medium underline underline-offset-4">Try again</button>
    </p>
  );
}
