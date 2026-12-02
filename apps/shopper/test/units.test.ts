import { describe, expect, it } from "vitest";
import { formatQor, formatUtc } from "../src/units.js";

describe("units", () => {
  it("writes uqor as QOR without trailing zeros", () => {
    expect(formatQor(1_300_000n)).toBe("1.3");
    expect(formatQor(300_000n)).toBe("0.3");
    expect(formatQor(1_000_000n)).toBe("1");
    expect(formatQor(1n)).toBe("0.000001");
    expect(formatQor(0n)).toBe("0");
  });

  it("writes a time the way the refusal reads", () => {
    expect(formatUtc(BigInt(Date.parse("2026-12-04T18:00:00Z") / 1000))).toBe("Fri 4 Dec at 18:00 UTC");
  });
});
