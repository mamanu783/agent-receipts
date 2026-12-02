import { WifiOff } from "lucide-react";
import { useEffect, useState } from "react";

/** A banner that appears when this device has no network connection. */
export function OfflineBanner() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);
  if (online) return null;
  return (
    <div className="offline flex items-center justify-center gap-2 border-b border-ink bg-bad px-4 py-2 text-center text-paper" role="alert">
      <WifiOff aria-hidden className="size-4 shrink-0" />
      You're offline. Nothing can be read from or sent to the testnet until you're back online.
    </div>
  );
}
