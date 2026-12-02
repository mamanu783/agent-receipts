/** An address in full, in groups of four so it can be compared character by character (never shortened). */
export function AddressFull({ address, label }: { address: string; label?: string }) {
  const prefix = address.startsWith("0x") ? "0x" : "";
  const body = address.slice(prefix.length);
  const groups = body.match(/.{1,4}/g) ?? [];
  return (
    <span className="address" title={address}>
      {label && <span className="address-label text-muted">{label} </span>}
      <code className="font-mono text-[0.92em] [overflow-wrap:anywhere]">{[prefix, ...groups].filter(Boolean).join(" ")}</code>
    </span>
  );
}
