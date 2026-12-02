import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAccount } from "wagmi";
import { REGISTRY_ADDRESS } from "../chain/generated/contracts";
import { EVM_CHAIN_ID } from "../chain/rest";
import { TestnetBadge } from "../ui/Badge";
import { Hash } from "../ui/Hash";
import { Notice } from "../ui/Notice";
import { OfflineBanner } from "../ui/OfflineBanner";
import { WalletButton } from "../ui/WalletButton";

export const LINKS = [
  { to: "/#how-it-works", label: "How it works" },
  { to: "/mandate", label: "Give a mandate" },
  { to: "/shop", label: "Shop" },
  { to: "/disputes", label: "Open a receipt" },
  { to: "/cards", label: "Publish a card" },
];

/** Pages where connecting QoreX is the next step get the filled Connect button; elsewhere it stays quiet. */
const WALLET_PAGES = ["/mandate", "/shop", "/cards"];

export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden>
      <path d="M7 3h22v27l-3.7-2.4L21.6 30l-3.6-2.4L14.4 30l-3.7-2.4L7 30z" fill="#B9FF66" stroke="#191A23" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 11h12M12 16h12M12 21h7" stroke="#191A23" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function NavItem({ to, label, onClick }: { to: string; label: string; onClick?: () => void }) {
  const { pathname } = useLocation();
  let base = "rounded-chip px-2 whitespace-nowrap underline-offset-8 decoration-2 decoration-lime hover:underline";
  base += onClick ? " py-3 text-lg" : " py-1.5";
  if (to.includes("#")) return <Link to={to} onClick={onClick} className={base}>{label}</Link>;
  const active = pathname === to || pathname.startsWith(`${to}/`);
  return (
    <NavLink to={to} onClick={onClick} aria-current={active ? "page" : undefined} className={`${base} ${active ? "bg-lime font-medium no-underline hover:no-underline" : ""}`}>
      {label}
    </NavLink>
  );
}

export function Layout() {
  const { chainId, isConnected } = useAccount();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const filled = !isConnected && WALLET_PAGES.some((p) => pathname.startsWith(p));
  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:border focus:border-ink focus:bg-lime focus:px-4 focus:py-2">Skip to content</a>
      <OfflineBanner />
      <header className="sticky top-0 z-40 border-b border-ink bg-paper">
        <div className="page flex h-16 items-center gap-3 lg:h-[76px] lg:gap-6">
          <Link to="/" className="flex shrink-0 items-center gap-2 rounded-chip">
            <BrandMark />
            <span className="text-xl font-bold tracking-tight sm:text-2xl">Agent Receipts</span>
          </Link>
          <nav aria-label="Main" className="hidden flex-1 items-center justify-center gap-1 xl:flex">
            {LINKS.map((l) => <NavItem key={l.to} {...l} />)}
          </nav>
          <div className="ml-auto flex items-center gap-3 xl:ml-0">
            <span className="hidden sm:inline-flex"><TestnetBadge /></span><span className="sm:hidden"><TestnetBadge short /></span>
            <div className="hidden sm:block"><WalletButton filled={filled} /></div>
            <button type="button" className="grid size-11 place-items-center rounded-control border border-ink xl:hidden" aria-expanded={open} aria-controls="mobile-menu" onClick={() => setOpen((o) => !o)}>
              {open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}
              <span className="sr-only">{open ? "Close the menu" : "Open the menu"}</span>
            </button>
          </div>
        </div>
        {open && (
          <div id="mobile-menu" className="border-t border-ink bg-paper xl:hidden">
            <nav aria-label="Main" className="page flex flex-col gap-1 py-4">
              {LINKS.map((l) => <NavItem key={l.to} {...l} onClick={() => setOpen(false)} />)}
              <div className="mt-3 sm:hidden"><WalletButton filled={filled} block /></div>
              <p className="mt-3 text-sm text-muted">QoreChain testnet (EVM chain id {EVM_CHAIN_ID}). Test money and demo accounts.</p>
            </nav>
          </div>
        )}
      </header>
      {isConnected && chainId !== EVM_CHAIN_ID && (
        <div className="page">
          <Notice tone="warning" title="Switch QoreX to the testnet">
            Agent Receipts runs on the QoreChain testnet only. Switch the network in QoreX and reload this page.
          </Notice>
        </div>
      )}
      <div id="main" className="flex-1">
        <Outlet />
      </div>
      <Footer />
    </div>
  );
}

function Footer() {
  return (
    <footer className="on-dark mt-20 rounded-t-[28px] bg-ink text-paper sm:rounded-t-card">
      <div className="page grid gap-8 py-12 md:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="flex items-center gap-2"><BrandMark /><span className="text-xl font-bold">Agent Receipts</span></div>
          <p className="mt-4 max-w-md text-muted-dark">When an AI agent buys something, every party gets the same sealed, tamper-proof receipt, so disputes are settled with evidence.</p>
          <nav aria-label="Footer" className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
            {LINKS.map((l) => <Link key={l.to} to={l.to} className="underline decoration-lime decoration-2 underline-offset-4 hover:text-lime">{l.label}</Link>)}
          </nav>
        </div>
        <div className="grid content-start gap-4 rounded-[24px] bg-panel p-5 text-sm">
          {REGISTRY_ADDRESS && (
            <div>
              <div className="caption text-lime">Receipts contract on QoreChain testnet</div>
              <Hash value={REGISTRY_ADDRESS} className="mt-1 text-paper" />
            </div>
          )}
          <p className="text-muted-dark">Signatures: ML-DSA-87. Sealing: ML-KEM-1024 + X25519. Open source under the MIT licence.</p>
        </div>
      </div>
      <div className="border-t border-panel">
        <p className="footer page py-5 text-sm text-muted-dark">Testnet demo: the money here is test money and the accounts are demo accounts.</p>
      </div>
    </footer>
  );
}
