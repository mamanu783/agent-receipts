import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

export type Tone = "info" | "success" | "warning" | "error" | "neutral";

const STYLE: Record<Tone, { box: string; icon: ReactNode; word: string }> = {
  info: { box: "bg-pending-bg text-ink", icon: <Info aria-hidden className="size-5 shrink-0 text-pending" />, word: "Note" },
  neutral: { box: "bg-mist text-ink", icon: <Info aria-hidden className="size-5 shrink-0 text-ink" />, word: "Note" },
  success: { box: "bg-ok-bg text-ink", icon: <CircleCheck aria-hidden className="size-5 shrink-0 text-ok" />, word: "Done" },
  warning: { box: "bg-warn-bg text-ink", icon: <TriangleAlert aria-hidden className="size-5 shrink-0 text-warn" />, word: "Warning" },
  error: { box: "bg-bad-bg text-ink", icon: <CircleX aria-hidden className="size-5 shrink-0 text-bad" />, word: "Refused" },
};

/** A plain-English status or refusal message, always with an icon and a word as well as a colour. */
export function Notice({ tone = "info", title, children }: { tone?: Tone; title?: string; children?: ReactNode }) {
  const s = STYLE[tone];
  return (
    <div className={`notice notice-${tone} my-4 flex gap-3 rounded-[20px] border border-ink px-4 py-3 ${s.box}`} role={tone === "error" ? "alert" : "status"}>
      <span className="mt-0.5">{s.icon}</span>
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className="sr-only">{s.word}: </span>
        {title && <strong className="block font-semibold">{title}</strong>}
        {children && <div className="[&_p]:my-1">{children}</div>}
      </div>
    </div>
  );
}
