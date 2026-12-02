import { parseAddress } from "@qorechain/qoresign";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Address, Hex } from "viem";
import { useRegistry } from "../../chain/useRegistry";
import { formatQor, formatUtc } from "../../ui/format";
import { shortHash } from "../../ui/Hash";
import { readPublicFacts, type PublicFacts } from "../receipt/publicFacts";
import type { ListClient } from "./openReceipt";

type RowState = { state: "waiting" } | { state: "ok"; facts: PublicFacts } | { state: "failed" };

/** One receipt sealed to the person, told apart by its public facts, read when the row scrolls into view. */
export function ReceiptRow({ hash, busy, onOpen }: { hash: Hex; busy: boolean; onOpen: () => void }) {
  const { registry, client } = useRegistry();
  const ref = useRef<HTMLLIElement>(null);
  const [visible, setVisible] = useState(false);
  const [row, setRow] = useState<RowState>({ state: "waiting" });

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !registry || !client) return;
    let live = true;
    readPublicFacts(client as unknown as ListClient, registry as Address, hash)
      .then((facts) => live && setRow(facts ? { state: "ok", facts } : { state: "failed" }))
      .catch(() => live && setRow({ state: "failed" }));
    return () => { live = false; };
  }, [visible, registry, client, hash]);

  return (
    <li ref={ref} className="card-tight flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
      <div className="min-w-0">
        {row.state === "ok" ? (
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <strong className="num text-xl font-semibold">{formatQor(row.facts.order.amount)} QOR</strong>
            <span className="text-sm">shop <code className="font-mono">{shortHash(parseAddress(row.facts.order.shop).bech32)}</code></span>
            <span className="text-sm">anchored {formatUtc(row.facts.anchoredAt)}</span>
            <span className="text-sm">{row.facts.parties.length} parties</span>
          </p>
        ) : (
          <p className="text-sm text-muted">{row.state === "failed" ? "Its public facts couldn't be read right now." : "Reading its public facts…"}</p>
        )}
        <code className="mt-1 block font-mono text-xs text-muted [overflow-wrap:anywhere]" title={hash}>{hash}</code>
      </div>
      <button type="button" disabled={busy} onClick={onOpen} className="btn btn-primary min-h-11 shrink-0 px-5 py-2">
        Open and check <ArrowRight aria-hidden className="size-4" />
      </button>
    </li>
  );
}
