import { Link } from "react-router-dom";

const STEPS = [
  { to: "/cards", title: "1. Publish your card", text: "Run the key tool once, then publish the card it writes so others can seal receipts to you." },
  { to: "/mandate", title: "2. Give a mandate", text: "Sign what your agent may spend, where and until when. QoreX shows you the whole text." },
  { to: "/shop", title: "3. Confirm an order", text: "The shop sees the agent's order and confirms it with its own signature." },
  { to: "/disputes", title: "4. Open the receipt", text: "Every party opens the same sealed receipt and sees what the mandate allowed and what the agent did." },
];

export function Home() {
  return (
    <main className="page">
      <h1>Receipts for what AI agents buy</h1>
      <p className="lead">When an AI agent buys something, every party gets the same sealed, tamper-proof receipt, so a dispute is settled with evidence.</p>
      <ol className="steps">
        {STEPS.map((s) => (
          <li key={s.to}>
            <Link to={s.to}>{s.title}</Link>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
      <p className="muted">Signatures are ML-DSA-87 and receipts are sealed with ML-KEM-1024 + X25519, so they stay valid and private after Q-Day.</p>
    </main>
  );
}
