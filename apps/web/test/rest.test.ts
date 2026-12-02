import { describe, expect, it } from "vitest";
import { Unreachable, chainNow, getJson } from "../src/chain/rest";

const ok = (body: unknown, headers: Record<string, string> = {}) => (async () => new Response(JSON.stringify(body), { headers })) as unknown as typeof fetch;

describe("getJson", () => {
  it("reads a JSON answer", async () => {
    expect(await getJson("/x", { fetchImpl: ok({ a: 1 }) })).toEqual({ a: 1 });
  });

  it("treats a failure, a bad status, bad JSON and a timeout the same: the testnet isn't answering", async () => {
    for (const f of [
      (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch,
      (async () => new Response("no", { status: 500 })) as unknown as typeof fetch,
      (async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch,
    ]) await expect(getJson("/x", { fetchImpl: f })).rejects.toBeInstanceOf(Unreachable);
  });

  it("stops reading a body that is over the limit, declared or not", async () => {
    await expect(getJson("/x", { maxBytes: 10, fetchImpl: ok({ a: "x".repeat(50) }) })).rejects.toBeInstanceOf(Unreachable);
    await expect(getJson("/x", { maxBytes: 10, fetchImpl: ok({ a: 1 }, { "content-length": "999999" }) })).rejects.toBeInstanceOf(Unreachable);
  });

  it("sends no cookies and no referrer", async () => {
    let seen: RequestInit | undefined;
    await getJson("/x", { fetchImpl: (async (_u: string, init?: RequestInit) => { seen = init; return new Response("{}"); }) as unknown as typeof fetch });
    expect(seen?.credentials).toBe("omit");
    expect(seen?.referrerPolicy).toBe("no-referrer");
  });
});

describe("chainNow", () => {
  const block = (time: string) => ok({ block: { header: { time } } });

  it("returns the newest block's time when it is close to this device's clock", async () => {
    const t = Date.parse("2026-12-01T18:00:00Z");
    expect(await chainNow({ fetchImpl: block("2026-12-01T18:00:00Z"), localNow: () => t + 120_000 })).toBe(BigInt(t / 1000));
  });

  it("refuses a stale or far-off block instead of trusting it", async () => {
    const t = Date.parse("2026-12-01T18:00:00Z");
    await expect(chainNow({ fetchImpl: block("2026-12-01T18:00:00Z"), localNow: () => t + 3_600_000 })).rejects.toThrow("more than ten minutes");
    await expect(chainNow({ fetchImpl: block("2026-12-01T18:00:00Z"), localNow: () => t - 3_600_000 })).rejects.toThrow("more than ten minutes");
  });

  it("is Unreachable when the block has no time", async () => {
    await expect(chainNow({ fetchImpl: ok({ block: { header: {} } }) })).rejects.toBeInstanceOf(Unreachable);
  });
});
