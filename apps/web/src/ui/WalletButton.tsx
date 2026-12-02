import { ConnectButton } from "@rainbow-me/rainbowkit";
import { Wallet } from "lucide-react";

/** RainbowKit's own Connect button, drawn in the app's style: outline where no wallet is needed, filled where it is the next step. */
export function WalletButton({ filled = false, block = false }: { filled?: boolean; block?: boolean }) {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
        const ready = mounted;
        const cls = `btn ${filled ? "btn-primary" : "btn-outline"} min-h-11 px-4 py-2 ${block ? "w-full" : ""}`;
        return (
          <div aria-hidden={!ready} className={ready ? "" : "pointer-events-none opacity-0"}>
            {!account || !chain ? (
              <button type="button" className={cls} onClick={openConnectModal}>
                <Wallet aria-hidden className="size-4" />
                Connect QoreX
              </button>
            ) : chain.unsupported ? (
              <button type="button" className={`btn min-h-11 border-ink bg-warn-bg px-4 py-2 text-ink ${block ? "w-full" : ""}`} onClick={openChainModal}>
                Wrong network
              </button>
            ) : (
              <button type="button" className={`btn btn-outline min-h-11 px-4 py-2 ${block ? "w-full" : ""}`} onClick={openAccountModal}>
                <span className="size-2.5 rounded-full border border-ink bg-lime" aria-hidden />
                <span className="font-mono text-sm">{account.displayName}</span>
              </button>
            )}
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}
