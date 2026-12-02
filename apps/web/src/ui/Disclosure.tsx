import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/** Details on demand: a native disclosure, keyboard-operable everywhere. */
export function Disclosure({ summary, children, className = "" }: { summary: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={`group rounded-[20px] border border-ink bg-paper ${className}`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-[20px] px-4 py-3 font-medium [&::-webkit-details-marker]:hidden">
        <span>{summary}</span>
        <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <div className="border-t border-ink px-4 py-3">{children}</div>
    </details>
  );
}
