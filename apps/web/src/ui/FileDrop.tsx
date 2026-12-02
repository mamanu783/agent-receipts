import { Upload } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/** A large file button that also takes a dropped file. The file is read on this device only. */
export function FileDrop({ label, hint, accept, disabled, onFile, compact = false }: { label: ReactNode; hint?: ReactNode; accept: string; disabled?: boolean; onFile: (file: File | undefined) => void; compact?: boolean }) {
  const id = useId();
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); if (!disabled) setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (!disabled) onFile(e.dataTransfer.files?.[0]); }}
      className={`relative rounded-[24px] border-2 border-dashed border-ink ${over ? "bg-lime" : "bg-mist"} ${compact ? "p-4" : "p-5 sm:p-7"} ${disabled ? "opacity-70" : ""}`}
    >
      <input id={id} type="file" accept={accept} disabled={disabled} className="peer sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <label htmlFor={id} className={`flex cursor-pointer flex-col gap-3 sm:flex-row sm:items-center ${disabled ? "cursor-not-allowed" : ""}`}>
        <span className="btn btn-primary w-full shrink-0 sm:w-auto">
          <Upload aria-hidden className="size-5" />
          {label}
        </span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </label>
      <span className="pointer-events-none absolute inset-0 rounded-[22px] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ink" />
    </div>
  );
}
