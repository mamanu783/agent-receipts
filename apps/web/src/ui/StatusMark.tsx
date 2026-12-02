import { CircleCheck, CircleQuestionMark, CircleX, Loader, TriangleAlert } from "lucide-react";

export type StatusKind = "pass" | "fail" | "warn" | "unknown" | "checking";

/** Each status keeps one colour, one icon and one word: colour is never the only sign. */
export const STATUS: Record<StatusKind, { word: string; text: string; bg: string }> = {
  pass: { word: "Passed", text: "text-ok", bg: "bg-ok-bg" },
  fail: { word: "Failed", text: "text-bad", bg: "bg-bad-bg" },
  warn: { word: "Warning", text: "text-warn", bg: "bg-warn-bg" },
  unknown: { word: "Couldn't check", text: "text-warn", bg: "bg-warn-bg" },
  checking: { word: "Checking…", text: "text-pending", bg: "bg-pending-bg" },
};

export function StatusIcon({ status, className = "size-5" }: { status: StatusKind; className?: string }) {
  const c = `${className} shrink-0 ${STATUS[status].text}`;
  if (status === "pass") return <CircleCheck aria-hidden className={c} />;
  if (status === "fail") return <CircleX aria-hidden className={c} />;
  if (status === "warn") return <TriangleAlert aria-hidden className={c} />;
  if (status === "unknown") return <CircleQuestionMark aria-hidden className={c} />;
  return <Loader aria-hidden className={`${c} motion-safe:animate-spin`} />;
}

/** An icon and the status word, in the status colour. */
export function StatusTag({ status }: { status: StatusKind }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-chip border border-ink px-1.5 py-0.5 text-xs font-semibold ${s.bg} text-ink`}>
      <StatusIcon status={status} className="size-3.5" />
      {s.word}
    </span>
  );
}
