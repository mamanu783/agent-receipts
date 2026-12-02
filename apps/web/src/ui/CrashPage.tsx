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
      <main className="page">
        <h1>Something went wrong</h1>
        <p>This page stopped working. Nothing was sent to the testnet. Your key files were not uploaded anywhere.</p>
        <button type="button" onClick={() => window.location.assign("/")}>Go to the start</button>
      </main>
    );
  }
}
