import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <section className="page">
      <h1>Page not found</h1>
      <p>There is nothing at this address. <Link to="/">Go to the start</Link>.</p>
    </section>
  );
}
