import { ExternalLink, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { STATUS, StatusIcon, type StatusKind } from "../../ui/StatusMark";

export interface TimelineStep {
  id: string;
  title: string;
  /** `sealed`: only the parties can read it; `empty`: nothing opened yet. */
  status: StatusKind | "sealed" | "empty";
  line?: ReactNode;
  detail?: ReactNode;
  time?: string;
  link?: { href: string; label: string };
}

/** The five steps of a purchase, in the order they happened, each with its check and where the fact comes from. */
export const STEP_TITLES = {
  mandate: "Mandate signed by the shopper",
  payment: "Payment sent by the agent",
  order: "Order placed on chain",
  confirmation: "Shop confirmed (ML-DSA-87)",
  anchor: "Receipt sealed and anchored",
} as const;

function Marker({ status }: { status: TimelineStep["status"] }) {
  if (status === "sealed") return <span className="grid size-8 place-items-center rounded-full border border-ink bg-ink text-lime"><Lock aria-hidden className="size-4" /></span>;
  if (status === "empty") return <span className="size-8 rounded-full border border-dashed border-ink bg-paper" />;
  return <span className={`grid size-8 place-items-center rounded-full border border-ink ${STATUS[status].bg}`}><StatusIcon status={status} className="size-5" /></span>;
}

const WORD: Record<TimelineStep["status"], string> = { ...Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.word])), sealed: "Sealed", empty: "Not opened yet" } as Record<TimelineStep["status"], string>;

/** K3, the evidence timeline: an ordered list, so it reads the same to a screen reader. */
export function EvidenceTimeline({ steps, children, caption = "checked against QoreChain testnet" }: { steps: TimelineStep[]; children?: ReactNode; caption?: string }) {
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="caption">Evidence</h3>
        <span className="text-xs text-muted">{caption}</span>
      </div>
      <ol className="relative grid gap-0" aria-live="polite">
        {steps.map((s, i) => {
          const last = i === steps.length - 1;
          const dashed = s.status === "fail" || s.status === "unknown" || s.status === "checking" || s.status === "empty";
          return (
            <li key={s.id} className="relative grid grid-cols-[2rem_1fr] gap-3 pb-5 last:pb-0">
              {!last && <span aria-hidden className={`absolute top-9 bottom-1 left-[15px] border-l-2 ${dashed ? "border-dashed" : ""} border-ink`} />}
              <Marker status={s.status} />
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <strong className="font-semibold">{s.title}</strong>
                  <span className="sr-only">: {WORD[s.status]}.</span>
                  {(s.time || s.link) && (
                    <span className="flex flex-wrap items-center gap-2 text-sm text-muted">
                      {s.time && <span className="num">{s.time}</span>}
                      {s.link && (
                        <a className="link inline-flex items-center gap-1 text-ink" href={s.link.href} target="_blank" rel="noreferrer noopener">
                          {s.link.label}
                          <ExternalLink aria-hidden className="size-3.5" />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      )}
                    </span>
                  )}
                </div>
                {s.line && <div className="text-sm">{s.line}</div>}
                {s.detail && <div className="text-sm text-muted">{s.detail}</div>}
              </div>
            </li>
          );
        })}
      </ol>
      {children}
    </div>
  );
}
