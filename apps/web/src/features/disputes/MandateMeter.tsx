import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { formatQor } from "../../ui/format";
import { meterScale } from "./rules";

/** A bar's value, or why it isn't drawn: no bar is drawn before its check passed. */
export type BarValue = { kind: "value"; uqor: bigint } | { kind: "sealed" } | { kind: "unverified"; text?: string } | { kind: "checking" };

const value = (uqor: bigint): BarValue => ({ kind: "value", uqor });
export const bar = { value, sealed: { kind: "sealed" } as BarValue, checking: { kind: "checking" } as BarValue, unverified: (text?: string): BarValue => ({ kind: "unverified", text }) };

function placeholder(v: BarValue) {
  if (v.kind === "sealed") return <span className="inline-flex items-center gap-1.5"><Lock aria-hidden className="size-4" />Sealed</span>;
  if (v.kind === "checking") return "Checking…";
  if (v.kind === "unverified") return v.text ?? "Not verified";
  return null;
}

/** "Allowed 1 QOR. Spent 1.3 QOR. 0.3 QOR over the mandate." */
export function meterLabel(allowed: BarValue, spent: BarValue): string {
  const a = allowed.kind === "value" ? `Allowed ${formatQor(allowed.uqor)} QOR.` : allowed.kind === "sealed" ? "Allowed: sealed, only the parties can read it." : "Allowed: not verified.";
  const s = spent.kind === "value" ? `Spent ${formatQor(spent.uqor)} QOR.` : "Spent: not verified.";
  const over = allowed.kind === "value" && spent.kind === "value" && spent.uqor > allowed.uqor ? ` ${formatQor(spent.uqor - allowed.uqor)} QOR over the mandate.` : "";
  return `${a} ${s}${over}`;
}

/**
 * K1, mandate vs actual: what the mandate allowed and what the order spent, on one scale. The overrun is
 * hatched in the danger colour and labelled, never colour alone.
 */
export function MandateMeter({ allowed, spent, animate = true, spentNote }: { allowed: BarValue; spent?: BarValue; animate?: boolean; spentNote?: string }) {
  const both = allowed.kind === "value" && spent?.kind === "value";
  const scale = both ? meterScale(allowed.uqor, spent.uqor) : undefined;
  const over = both && spent.uqor > allowed.uqor ? spent.uqor - allowed.uqor : 0n;
  const allowedPct = scale ? scale.allowedPct : 100;
  const spentPct = scale ? scale.spentPct : allowed.kind !== "value" && spent?.kind === "value" ? 72 : 100;
  const grow = animate ? "grow-x" : "";

  return (
    <div role="img" aria-label={meterLabel(allowed, spent ?? bar.unverified())} className="relative grid gap-3">
      <Row label="Allowed" value={allowed.kind === "value" ? `${formatQor(allowed.uqor)} QOR` : undefined} limitPct={scale?.allowedPct}>
        {allowed.kind === "value" ? (
          <div className="h-full rounded-[8px] border border-ink bg-lime" style={{ width: `${allowedPct}%` }} />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-[8px] border border-dashed border-ink bg-mist text-sm font-medium">{placeholder(allowed)}</div>
        )}
      </Row>
      {spent && (
        <Row label="Spent" value={spent.kind === "value" ? `${formatQor(spent.uqor)} QOR` : undefined} note={spentNote} limitPct={scale?.allowedPct}>
          {spent.kind === "value" ? (
            <div className={`flex h-full ${grow}`} style={{ width: `${Math.max(spentPct + (scale?.overPct ?? 0), 1)}%` }}>
              <div className={`h-full min-w-1 border border-ink bg-ink ${over > 0n ? "rounded-l-[8px]" : "rounded-[8px]"}`} style={{ width: `${(spentPct / Math.max(spentPct + (scale?.overPct ?? 0), 0.01)) * 100}%` }} />
              {over > 0n && <div className="hatch h-full flex-1 rounded-r-[8px] border border-l-0 border-ink" />}
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-[8px] border border-dashed border-ink bg-mist text-sm font-medium">{placeholder(spent)}</div>
          )}
        </Row>
      )}
      {scale && (
        <div className="grid grid-cols-[4.75rem_1fr_6.5rem] gap-3 sm:grid-cols-[5.5rem_1fr_7rem]" aria-hidden>
          <span />
          <div className="relative h-4">
            <span className="absolute -translate-x-1/2 text-xs font-medium whitespace-nowrap" style={{ left: `${Math.min(Math.max(scale.allowedPct, 8), 92)}%` }}>limit</span>
          </div>
          <span className="text-right text-sm font-semibold text-bad">{over > 0n ? `+${formatQor(over)} QOR over` : ""}{scale.broken ? " ≫" : ""}</span>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, note, limitPct, children }: { label: string; value?: string; note?: string; limitPct?: number; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[4.75rem_1fr_6.5rem] items-center gap-3 sm:grid-cols-[5.5rem_1fr_7rem]">
      <span className="text-sm font-semibold">{label}</span>
      <div className="relative h-9 rounded-[10px] bg-mist p-1">
        {children}
        {limitPct !== undefined && <div aria-hidden className="absolute -top-1 -bottom-1 border-l-2 border-dashed border-ink" style={{ left: `calc(4px + (100% - 8px) * ${limitPct / 100})` }} />}
      </div>
      <span className="num text-right font-semibold">
        {value ?? "—"}
        {note && <span className="block text-xs font-normal text-muted">{note}</span>}
      </span>
    </div>
  );
}
