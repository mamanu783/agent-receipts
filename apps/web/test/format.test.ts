import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/chain/canonical";
import { formatQor, formatUtc } from "../src/ui/format";
import { explain } from "../src/features/refusals";

describe("format", () => {
  it("writes QOR and times as the messages read", () => {
    expect(formatQor(1_300_000n)).toBe("1.3");
    expect(formatQor(1_000_000n)).toBe("1");
    expect(formatQor(1n)).toBe("0.000001");
    expect(formatUtc(BigInt(Date.parse("2026-12-04T18:00:00Z") / 1000))).toBe("Fri 4 Dec at 18:00 UTC");
  });
});

describe("canonicalJson", () => {
  it("sorts keys and writes no spaces, exactly as the agent does", () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: true, y: null }], c: "x" } })).toBe('{"a":{"c":"x","d":[3,{"y":null,"z":true}]},"b":1}');
    expect(() => canonicalJson({ a: 1.5 })).toThrow("whole numbers");
    expect(() => canonicalJson({ a: undefined })).toThrow("cannot be written");
  });
});

describe("explain", () => {
  it("does not show a raw error to a person", () => {
    expect(explain(new Error("Something specific"))).toBe("Something specific");
  });
});
