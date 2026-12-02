import { describe, expect, it } from "vitest";
import { ensureWindow, renewalReason } from "../src/window.js";

const T = { minBlocks: 50n, minTxs: 1n, minValueUqor: 100n };
const REGISTRY = "0x00000000000000000000000000000000000000a1";
const window = (over: Record<string, unknown> = {}) => ({ found: true, live: true, remainingBlocks: 500n, remainingTxs: 3n, remainingValue: 1000n, nativeOnly: false, allowedTargets: [REGISTRY], ...over }) as never;

describe("renewalReason", () => {
  it("leaves a window alone that serves the registry with enough left", () => {
    expect(renewalReason(window(), [REGISTRY], T)).toBeNull();
    expect(renewalReason(window({ allowedTargets: [REGISTRY.toUpperCase().replace("0X", "0x")] }), [REGISTRY], T)).toBeNull();
  });

  it("renews a missing, expired or differently scoped window, and one that is nearly used up", () => {
    expect(renewalReason(window({ found: false }), [REGISTRY], T)).toBe("missing");
    expect(renewalReason(window({ live: false }), [REGISTRY], T)).toBe("expired");
    expect(renewalReason(window({ allowedTargets: [] }), [REGISTRY], T)).toBe("targets-changed");
    expect(renewalReason(window({ allowedTargets: [REGISTRY, "0x00000000000000000000000000000000000000b1"] }), [REGISTRY], T)).toBe("targets-changed");
    expect(renewalReason(window({ nativeOnly: true }), [REGISTRY], T)).toBe("targets-changed");
    expect(renewalReason(window({ remainingBlocks: 10n }), [REGISTRY], T)).toBe("few-blocks");
    expect(renewalReason(window({ remainingTxs: 0n }), [REGISTRY], T)).toBe("few-txs");
    expect(renewalReason(window({ remainingValue: 5n }), [REGISTRY], T)).toBe("little-value");
  });
});

describe("ensureWindow", () => {
  const account = { address: "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k", async signAndBroadcast() { return { code: 0, transactionHash: "AB" }; } };
  const base = { rest: "https://rest.test", account, blocks: 600n, maxTxs: 3n, maxValueUqor: 1000n, thresholds: T };

  it("never opens a window without a list of contracts, or with an address that is not one", async () => {
    await expect(ensureWindow({ ...base, targets: [] })).rejects.toThrow("without a list is never opened");
    await expect(ensureWindow({ ...base, targets: ["not an address"] })).rejects.toThrow("without a list is never opened");
    await expect(ensureWindow({ ...base, targets: Array(17).fill(REGISTRY) })).rejects.toThrow("without a list is never opened");
  });

  it("refuses a size outside what the chain allows before asking the chain", async () => {
    for (const over of [{ blocks: 0n }, { blocks: 17_281n }, { maxTxs: 0n }, { maxTxs: 1001n }, { maxValueUqor: 0n }]) {
      await expect(ensureWindow({ ...base, targets: [REGISTRY], ...over })).rejects.toThrow("outside what the chain allows");
    }
  });
});
