import { envelopeToText, seal, sealKeysFromSeed } from "@qorechain/qoreseal";
import { describe, expect, it } from "vitest";
import { bytesToHex, type Address, type Hex } from "viem";
import { Unreachable } from "../src/chain/rest";
import { keyFileFromSeed, keyFileText } from "../src/chain/keyFile";
import { listReceipts, openSealed, readSealed, type ListClient } from "../src/features/disputes/openReceipt";

const CHAIN = "qorechain-diana";
const PURPOSE = "agent-receipts/v1";
const ADDRESSES = ["qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k", "qor1g8dhrel05jk58dpj3hma23qsd20vqqh28jj6fy", "qor19zruxez2ddpnm07cd2m56nsg8w0lk88ra8ttl6", "qor1wqe8t34j05y2nug0s3gkcnxe4euxhpxgfcx8av"];
const seedOf = (n: number) => new Uint8Array(32).fill(n);
const keyFile = (n: number) => keyFileText(keyFileFromSeed({ address: ADDRESSES[n], chainId: CHAIN, index: 0, seed: seedOf(n + 1) }));
const keys = (n: number) => sealKeysFromSeed(seedOf(n + 1));
const plaintext = new TextEncoder().encode('{"kind":"agent-receipt"}');
const envelope = () => seal({ chainId: CHAIN, purpose: PURPOSE, mode: "hybrid", plaintext, recipients: [0, 1, 2].map((n) => ({ mlkemPublicKey: keys(n).mlkemPublicKey, x25519PublicKey: keys(n).x25519PublicKey })) });

describe("openSealed", () => {
  it("opens the same receipt for each of the three parties, from bytes or from text", () => {
    const e = envelope();
    for (const n of [0, 1, 2]) {
      expect(openSealed(e, keyFile(n))).toEqual(plaintext);
      expect(openSealed(envelopeToText(e), keyFile(n))).toEqual(plaintext);
    }
  });

  it("tells an outsider the receipt isn't sealed to them", () => {
    expect(() => openSealed(envelope(), keyFile(3))).toThrow("This receipt isn't sealed to you.");
  });

  it("refuses an envelope with one changed byte", () => {
    const e = envelope();
    e[e.length - 5] ^= 1;
    expect(() => openSealed(e, keyFile(0))).toThrow("This receipt was changed after it was sealed, or it isn't for you.");
  });

  it("refuses an envelope sealed for another app", () => {
    const other = seal({ chainId: CHAIN, purpose: "other-app/v1", mode: "hybrid", plaintext, recipients: [{ mlkemPublicKey: keys(0).mlkemPublicKey, x25519PublicKey: keys(0).x25519PublicKey }] });
    expect(() => openSealed(other, keyFile(0))).toThrow();
  });

  it("refuses anything that is not a sealed receipt, and a key file that is not one", () => {
    expect(() => openSealed(new Uint8Array([1, 2, 3]), keyFile(0))).toThrow("This is not a sealed receipt.");
    expect(() => openSealed("qoreseal:nonsense", keyFile(0))).toThrow();
    expect(() => openSealed(envelope(), '{"kind":"agent-receipts-key","version":1,"mnemonic":"x"}')).toThrow("holds only");
    expect(() => openSealed(envelope(), "not json")).toThrow();
  });

  it("refuses a key file made for another chain", () => {
    const other = keyFileText(keyFileFromSeed({ address: ADDRESSES[0], chainId: "qorechain-other", index: 0, seed: seedOf(1) }));
    expect(() => openSealed(envelope(), other)).toThrow("This key file is for chain qorechain-other, not qorechain-diana.");
  });

  it("refuses a sealed receipt over the size limit before decrypting it", () => {
    const big = seal({ chainId: CHAIN, purpose: PURPOSE, mode: "hybrid", plaintext: new Uint8Array(70_000), recipients: [{ mlkemPublicKey: keys(0).mlkemPublicKey, x25519PublicKey: keys(0).x25519PublicKey }] });
    expect(() => openSealed(big, keyFile(0))).toThrow();
  });
});

const REGISTRY = "0x00000000000000000000000000000000000000a1" as Address;
const hashes = Array.from({ length: 250 }, (_, i) => `0x${i.toString(16).padStart(64, "0")}` as Hex);
const client = (over: Partial<Record<string, (args: readonly unknown[]) => unknown>> = {}, events: unknown[] = []): ListClient => ({
  async readContract({ functionName, args = [] }) {
    const f = over[functionName];
    if (f) return f(args);
    if (functionName === "partyBundleCount") return BigInt(hashes.length);
    if (functionName === "partyBundles") return hashes.slice(Number(args[1]), Number(args[1]) + Math.min(Number(args[2]), 100));
    if (functionName === "status") return [1n, 42n, hashes[0], []];
    throw new Error(`unexpected ${functionName}`);
  },
  async getContractEvents() { return events as never; },
});

describe("listReceipts", () => {
  it("reads every page to the contract's count", async () => {
    expect(await listReceipts(client(), REGISTRY, ADDRESSES[0] as Address)).toEqual(hashes);
  });

  it("treats a short answer as a failure to read, never as a shorter list", async () => {
    const short = client({ partyBundles: (a) => (Number(a[1]) === 200 ? hashes.slice(200, 210) : hashes.slice(Number(a[1]), Number(a[1]) + 100)) });
    await expect(listReceipts(short, REGISTRY, ADDRESSES[0] as Address)).rejects.toBeInstanceOf(Unreachable);
  });

  it("treats a node that does not answer as unreachable", async () => {
    const down = client({ partyBundleCount: () => { throw new Error("fetch failed"); } });
    await expect(listReceipts(down, REGISTRY, ADDRESSES[0] as Address)).rejects.toBeInstanceOf(Unreachable);
  });
});

describe("readSealed", () => {
  it("reads the sealed bytes from the event in the block the anchor names", async () => {
    const sealed = bytesToHex(new Uint8Array([1, 2, 3]));
    expect(await readSealed(client({}, [{ args: { sealedBundle: sealed } }]), REGISTRY, hashes[0])).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("says a hash that was never anchored doesn't match the chain", async () => {
    await expect(readSealed(client({ status: () => [0n, 0n, hashes[0], []] }), REGISTRY, hashes[1])).rejects.toThrow("This receipt doesn't match what was anchored on chain.");
  });

  it("is unreachable when the anchored event can't be found, never an empty receipt", async () => {
    await expect(readSealed(client({}, []), REGISTRY, hashes[0])).rejects.toBeInstanceOf(Unreachable);
  });
});
