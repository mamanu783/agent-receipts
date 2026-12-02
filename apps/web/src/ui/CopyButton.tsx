import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Copies a value and says so in words, announced politely to screen readers. */
export function CopyButton({ value, label = "Copy", className = "" }: { value: string; label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button type="button" onClick={() => void copy()} className={`inline-flex min-h-11 items-center gap-1.5 rounded-control border border-ink bg-paper px-3 py-1.5 text-sm font-medium hover:bg-lime ${className}`}>
      {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </button>
  );
}
