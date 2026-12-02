import { parseAddress } from "@qorechain/qoresign";
import { Lock, Store, UserRound, Landmark, Bot } from "lucide-react";
import { shortHash } from "../../ui/Hash";
import { roleOf } from "./demo";
import { formatKb } from "./publicFacts";

function RoleIcon({ role }: { role: string }) {
  const c = "size-5";
  if (role === "Shopper") return <UserRound aria-hidden className={c} />;
  if (role === "Shop") return <Store aria-hidden className={c} />;
  if (role === "Payment provider") return <Landmark aria-hidden className={c} />;
  if (role === "Shopping agent") return <Bot aria-hidden className={c} />;
  return <Lock aria-hidden className={c} />;
}

const TILT = ["sm:-rotate-3", "sm:rotate-0 sm:-translate-y-2", "sm:rotate-3", "sm:-rotate-2", "sm:rotate-2", "sm:-rotate-1", "sm:rotate-1", "sm:rotate-0"];

/**
 * K2, one receipt and N sealed copies: the same receipt for every party, with one shared hash, and only
 * ciphertext for everyone else. Parties come from the registry's `status`; roles from the demo accounts.
 */
export function SealedCopies({ bundleHash, parties, ciphertext, state }: { bundleHash: string; parties?: readonly string[]; ciphertext?: { size: number; head: string }; state: "loading" | "ok" | "unreachable" | "missing" }) {
  if (state === "unreachable") return <p className="rounded-[20px] border border-ink bg-mist p-4 text-sm">Couldn't reach the testnet just now.</p>;
  if (state === "missing") return <p className="rounded-[20px] border border-ink bg-mist p-4 text-sm">This receipt isn't anchored on chain.</p>;
  const list = state === "ok" && parties ? parties : [undefined, undefined, undefined];
  const n = list.length;
  const fallback = parties ? `This receipt is sealed to ${n} parties: ${parties.map((p, i) => `${roleOf(p, i).toLowerCase()} ${parseAddress(p).bech32}`).join(", ")}.` : "Reading the parties from the testnet.";
  return (
    <figure className="fade-in m-0">
      <figcaption className="caption mb-4 flex items-center gap-2"><span className="hl">One receipt</span><span>·</span><span className="num">{state === "ok" ? `${n} sealed copies` : "reading…"}</span></figcaption>
      <p className="sr-only">{fallback}</p>
      <ul aria-hidden className={`grid gap-3 ${n <= 3 ? "sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}>
        {list.map((p, i) => {
          const role = p ? roleOf(p, i) : "";
          return (
            <li key={p ?? i} className={`card-tight flex items-center gap-3 p-3 sm:flex-col sm:items-start sm:p-4 ${TILT[i % TILT.length]} ${p ? "" : "animate-pulse bg-mist"}`}>
              <span className="grid size-10 shrink-0 place-items-center rounded-full border border-ink bg-lime"><Lock aria-hidden className="size-5" /></span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-semibold">{p && <RoleIcon role={role} />}{p ? role : "…"}</div>
                <code className="block truncate font-mono text-xs text-muted">{p ? shortHash(parseAddress(p).bech32) : " "}</code>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 text-sm">
        <span className="font-semibold">Same receipt</span> · hash <code className="font-mono" title={bundleHash}>{shortHash(bundleHash)}</code>
      </p>
      <div className="on-dark mt-3 rounded-[20px] border border-ink bg-ink p-4 text-paper">
        <div className="caption text-muted-dark">What everyone else sees</div>
        <code className="mt-1 block font-mono text-sm break-all text-lime">{ciphertext ? `${ciphertext.head}… ${formatKb(ciphertext.size)} sealed` : "reading the ciphertext…"}</code>
        <p className="mt-2 text-sm text-muted-dark">Sealed with ML-KEM-1024 + X25519. Only {state === "ok" ? `these ${n}` : "its"} parties can open it.</p>
      </div>
    </figure>
  );
}
