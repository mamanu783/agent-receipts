import { Notice } from "./Notice";

/** Shown when the testnet doesn't answer: a failed check is never shown as an empty or successful result. */
export function TryAgain({ onRetry, message }: { onRetry: () => void; message?: string }) {
  return (
    <Notice tone="warning" title="The testnet isn't answering">
      <p>{message ?? "This couldn't be checked right now."}</p>
      <button type="button" onClick={onRetry}>Try again</button>
    </Notice>
  );
}
