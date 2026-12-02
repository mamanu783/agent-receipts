import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export function NotFound() {
  return (
    <section className="page py-16 lg:py-24">
      <div className="card grid gap-8 bg-mist p-8 sm:p-12 md:grid-cols-[auto_1fr] md:items-center">
        <p aria-hidden className="text-[96px] leading-none font-medium sm:text-[140px]"><span className="hl">404</span></p>
        <div>
          <h1 className="text-3xl font-medium sm:text-4xl">Page not found</h1>
          <p className="mt-3 text-lg">There is nothing at this address. <Link to="/" className="link">Go to the start</Link>.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/" className="btn btn-primary">Go to the start <ArrowRight aria-hidden className="size-5" /></Link>
            <Link to="/disputes" className="btn btn-outline">Open a receipt</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
