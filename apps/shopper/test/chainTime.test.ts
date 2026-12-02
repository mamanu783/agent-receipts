import { afterEach, describe, expect, it, vi } from "vitest";
import { chainNow } from "../src/chainTime.js";

const answer = (time: string) => Response.json({ block: { header: { time } } });

afterEach(() => vi.unstubAllGlobals());

describe("chainNow", () => {
  it("returns the newest block's time when it matches this device's clock", async () => {
    vi.stubGlobal("fetch", async () => answer("2026-12-01T18:00:00.000Z"));
    expect(await chainNow("https://r", () => Date.parse("2026-12-01T18:03:00Z"))).toBe(BigInt(Date.parse("2026-12-01T18:00:00Z") / 1000));
  });

  it("refuses a newest block far from the clock, in either direction", async () => {
    vi.stubGlobal("fetch", async () => answer("2026-12-01T18:00:00.000Z"));
    await expect(chainNow("https://r", () => Date.parse("2026-12-01T19:00:00Z"))).rejects.toThrow("more than ten minutes");
    await expect(chainNow("https://r", () => Date.parse("2026-12-01T16:00:00Z"))).rejects.toThrow("more than ten minutes");
  });

  it("says the testnet isn't answering when it does not, and never guesses a time", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    await expect(chainNow("https://r")).rejects.toThrow("isn't answering");
    vi.stubGlobal("fetch", async () => new Response("no", { status: 500 }));
    await expect(chainNow("https://r")).rejects.toThrow("isn't answering");
    vi.stubGlobal("fetch", async () => Response.json({ block: { header: {} } }));
    await expect(chainNow("https://r")).rejects.toThrow("no time");
  });
});
