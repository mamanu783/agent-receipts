import { useCallback, useEffect, useState } from "react";
import type { Address, Hex } from "viem";
import { Unreachable } from "../../chain/rest";
import { useRegistry } from "../../chain/useRegistry";
import type { ListClient } from "../disputes/openReceipt";
import { readCiphertext, readPublicFacts, type PublicFacts } from "./publicFacts";

export type PublicState = { state: "loading" } | { state: "missing" } | { state: "unreachable" } | { state: "error"; message: string } | { state: "ok"; facts: PublicFacts };

/** Reads a receipt's public facts and, separately, its ciphertext. A node that doesn't answer is never shown as data. */
export function usePublicReceipt(bundleHash: Hex | undefined) {
  const { registry, client } = useRegistry();
  const [result, setResult] = useState<PublicState>({ state: "loading" });
  const [ciphertext, setCiphertext] = useState<{ size: number; head: string }>();
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!bundleHash || !registry || !client) return;
    let live = true;
    setResult({ state: "loading" });
    setCiphertext(undefined);
    const c = client as unknown as ListClient;
    readPublicFacts(c, registry as Address, bundleHash)
      .then((facts) => {
        if (!live) return;
        setResult(facts ? { state: "ok", facts } : { state: "missing" });
        if (facts) readCiphertext(c, registry as Address, bundleHash).then((x) => live && setCiphertext(x)).catch(() => undefined);
      })
      .catch((e) => live && setResult(e instanceof Unreachable ? { state: "unreachable" } : { state: "error", message: e instanceof Error ? e.message : "Something went wrong." }));
    return () => { live = false; };
  }, [bundleHash, registry, client, attempt]);

  return { result, ciphertext, retry, deployed: Boolean(registry) };
}
