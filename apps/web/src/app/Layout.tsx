import { ConnectButton } from "@rainbow-me/rainbowkit";
import { NavLink, Outlet } from "react-router-dom";
import { useAccount } from "wagmi";
import { EVM_CHAIN_ID } from "../chain/rest";
import { Notice } from "../ui/Notice";
import { OfflineBanner } from "../ui/OfflineBanner";

const LINKS = [
  { to: "/mandate", label: "Give a mandate" },
  { to: "/shop", label: "Shop console" },
  { to: "/disputes", label: "Dispute centre" },
  { to: "/cards", label: "Publish a card" },
];

export function Layout() {
  const { chainId, isConnected } = useAccount();
  return (
    <>
      <OfflineBanner />
      <header className="header">
        <NavLink to="/" className="brand">Agent Receipts</NavLink>
        <nav aria-label="Main">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive ? "active" : undefined)}>{l.label}</NavLink>
          ))}
        </nav>
        <ConnectButton showBalance={false} chainStatus="icon" />
      </header>
      {isConnected && chainId !== EVM_CHAIN_ID && (
        <div className="page">
          <Notice tone="warning" title="Switch QoreX to the testnet">
            Agent Receipts runs on the QoreChain testnet only. Switch the network in QoreX and reload this page.
          </Notice>
        </div>
      )}
      <Outlet />
      <footer className="footer">Testnet demo: the money here is test money and the accounts are demo accounts.</footer>
    </>
  );
}
