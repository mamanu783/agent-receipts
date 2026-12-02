import { toBase64 } from "@qorechain/qoresign";
import { afterEach, describe, expect, it } from "vitest";
import { detectQorex, signText } from "../src/chain/qorex";

const ADDRESS = "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k";
const goodSignature = () => ({ signatureType: "ml-dsa-87-hybrid", classical: { keyType: "eth_secp256k1", publicKey: "AA==", signature: "AA==" }, pq: { algorithmId: 1, signature: toBase64(new Uint8Array(4627)) } });
const install = (over: Record<string, unknown> = {}) => {
  (globalThis as { qorex?: unknown }).qorex = { native: { capabilities: ["signArbitrary"], enable: async () => undefined, getKey: async () => ({ bech32Address: ADDRESS }), signArbitrary: async () => goodSignature(), ...over } };
};
afterEach(() => { delete (globalThis as { qorex?: unknown }).qorex; });
const sign = (text = "receipts-v1|x|9800|1") => signText({ chainId: "qorechain-diana", signer: ADDRESS, text });

describe("detectQorex", () => {
  it("says QoreX is missing, present, and able to sign by capability or by method", () => {
    expect(detectQorex()).toEqual({ present: false, canSignText: false });
    install();
    expect(detectQorex()).toEqual({ present: true, canSignText: true });
    install({ capabilities: undefined });
    expect(detectQorex().canSignText).toBe(true);
    install({ capabilities: [], signArbitrary: undefined });
    expect(detectQorex().canSignText).toBe(false);
  });
});

describe("signText", () => {
  it("returns the signature when both layers are there", async () => {
    install();
    expect((await sign()).signatureType).toBe("ml-dsa-87-hybrid");
  });

  it("refuses a text QoreX would refuse, before asking", async () => {
    install({ signArbitrary: async () => { throw new Error("must not be called"); } });
    await expect(sign("")).rejects.toThrow("between 1 and 4,096 bytes");
    await expect(sign("x".repeat(4097))).rejects.toThrow("between 1 and 4,096 bytes");
    await expect(sign("qorechain-pqc-hybrid-v2 x")).rejects.toThrow("another QoreChain signing domain");
  });

  it("says QoreX is missing or too old", async () => {
    await expect(sign()).rejects.toThrow("QoreX isn't available here");
  });

  it("refuses when QoreX is showing another account than the one connected", async () => {
    install({ getKey: async () => ({ bech32Address: "qor1g8dhrel05jk58dpj3hma23qsd20vqqh28jj6fy" }) });
    await expect(sign()).rejects.toThrow("different account");
  });

  it("explains a refusal, a missing signing key and anything else in plain words", async () => {
    install({ signArbitrary: async () => { throw Object.assign(new Error("QoreX: signature rejected"), { code: 4001 }); } });
    await expect(sign()).rejects.toThrow("You declined in QoreX, so nothing was signed.");
    install({ signArbitrary: async () => { throw Object.assign(new Error("x"), { code: 4100, reason: "pqc-key-missing" }); } });
    await expect(sign()).rejects.toThrow("no registered signing key yet");
    install({ signArbitrary: async () => { throw Object.assign(new Error("x"), { code: 4100 }); } });
    await expect(sign()).rejects.toThrow("coin type 60");
    install({ signArbitrary: async () => { throw new Error("internal stack detail"); } });
    await expect(sign()).rejects.toThrow("couldn't sign this");
  });

  it("refuses an answer without both signature layers or with a signature of the wrong size", async () => {
    for (const bad of [null, {}, { ...goodSignature(), signatureType: "secp256k1" }, { ...goodSignature(), classical: undefined }, { ...goodSignature(), pq: { algorithmId: 1, signature: toBase64(new Uint8Array(10)) } }, { ...goodSignature(), pq: undefined }, { ...goodSignature(), pq: { algorithmId: 1, signature: "***" } }]) {
      install({ signArbitrary: async () => bad });
      await expect(sign()).rejects.toThrow("doesn't have both the classical and the ML-DSA-87 part");
    }
  });
});
