import { CopyButton } from "./CopyButton";

/** "0x2d5a…" → ["0x", "2d5a", …]: groups of four, so two hashes can be compared character by character. */
export function hashGroups(value: string): string[] {
  const prefix = value.startsWith("0x") ? "0x" : "";
  return [prefix, ...(value.slice(prefix.length).match(/.{1,4}/g) ?? [])].filter(Boolean);
}

/** The first two and the last group, for a label; the full value is always one step away. */
export function shortHash(value: string): string {
  const g = hashGroups(value);
  const head = g[0] === "0x" ? g.slice(0, 3) : g.slice(0, 2);
  return g.length <= head.length + 2 ? g.join(" ") : `${head.join(" ")} … ${g[g.length - 1]}`;
}

/** A hash or address in full, in groups of four, with an optional Copy button. */
export function Hash({ value, copy = false, className = "" }: { value: string; copy?: boolean; className?: string }) {
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <code className="font-mono text-[0.9em] leading-relaxed [overflow-wrap:anywhere]" title={value}>{hashGroups(value).join(" ")}</code>
      {copy && <CopyButton value={value} />}
    </span>
  );
}
