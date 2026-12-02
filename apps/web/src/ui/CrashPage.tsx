import { Component, type ErrorInfo, type ReactNode } from "react";

/** Catches a page that crashed and shows a plain message: never a stack trace or an error's text. */
export class CrashPage extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Nothing is logged: an error can carry an address, a file name or a value from a key file.
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main className="page-narrow py-16">
        <div className="card bg-mist p-8 sm:p-12">
          <h1 className="text-3xl font-medium"><span className="hl">Something went wrong</span></h1>
          <p className="mt-4 text-lg">This page stopped working. Nothing was sent to the testnet. Your key files were not uploaded anywhere.</p>
          <button type="button" className="btn btn-primary mt-6" onClick={() => window.location.assign("/")}>Go to the start</button>
        </div>
      </main>
    );
  }
}
