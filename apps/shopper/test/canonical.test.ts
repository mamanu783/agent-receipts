import { describe, expect, it } from "vitest";
import { canonicalJson, hashBundle } from "../src/canonical.js";

describe("canonicalJson", () => {
  it("sorts keys at every depth and writes no spaces", () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: true, y: null }], c: "x" } })).toBe('{"a":{"c":"x","d":[3,{"y":null,"z":true}]},"b":1}');
  });

  it("gives the same bytes whatever order the keys were added in", () => {
    expect(canonicalJson({ one: 1, two: 2 })).toBe(canonicalJson({ two: 2, one: 1 }));
  });

  it("keeps non-ASCII text and escapes quotes", () => {
    expect(canonicalJson({ name: 'café "x"' })).toBe('{"name":"café \\"x\\""}');
  });

  it("refuses numbers that are not whole, and values that are not data", () => {
    expect(() => canonicalJson({ a: 1.5 })).toThrow("whole numbers");
    expect(() => canonicalJson({ a: Number.NaN })).toThrow("whole numbers");
    expect(() => canonicalJson({ a: undefined })).toThrow("cannot be written");
    expect(() => canonicalJson({ a: 10n })).toThrow("cannot be written");
  });

  it("hashes the exact canonical bytes", () => {
    const { bytes, hash } = hashBundle({ b: 2, a: 1 });
    expect(new TextDecoder().decode(bytes)).toBe('{"a":1,"b":2}');
    expect(hash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(hashBundle({ a: 1, b: 2 }).hash).toBe(hash);
    expect(hashBundle({ a: 1, b: 3 }).hash).not.toBe(hash);
  });
});
