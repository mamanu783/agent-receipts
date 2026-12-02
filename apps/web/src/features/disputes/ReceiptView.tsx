import { formatUtc } from "../../ui/format";
import type { Report } from "./checkBundle";
import type { BundleEvidence } from "./bundle";

const MARK = { pass: "✓", fail: "✗", warn: "!", unknown: "?" } as const;

/** The checks and the verdict hint for one opened receipt. */
export function ReceiptView({ bundle, report }: { bundle: BundleEvidence; report: Report }) {
  const total = bundle.cart.items.reduce((s, i) => s + BigInt(i.quantity) * BigInt(i.unitPrice), 0n);
  return (
    <div className="receipt">
      <div className={`verdict verdict-${report.verdict.kind}`} role="status">{report.verdict.message}</div>
      <p className="muted">A hint drawn from signed evidence, not a ruling.</p>
      <ul className="checks">
        {report.checks.map((c) => (
          <li key={c.id} className={`check check-${c.status}`}>
            <span className="mark" aria-label={c.status}>{MARK[c.status]}</span>
            <div><strong>{c.title}</strong><div>{c.detail}</div></div>
          </li>
        ))}
      </ul>
      <h3>What was bought</h3>
      <ul>{bundle.cart.items.map((i) => <li key={i.name}>{i.quantity} × {i.name}, {i.unitPrice} uqor each</li>)}</ul>
      <p className="muted">Total {total.toString()} uqor, category "{bundle.cart.category}".</p>
      <h3>What the agent did</h3>
      <ol>{bundle.actions.map((a, n) => <li key={n}><code>{a.step}</code> {a.detail}</li>)}</ol>
      <p className="muted">Mandate text: <code>{bundle.mandate.text}</code></p>
      <p className="muted">Receipt read on {formatUtc(BigInt(Math.floor(Date.now() / 1000)))}.</p>
    </div>
  );
}
