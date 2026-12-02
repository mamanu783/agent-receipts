import { describe, expect, it } from "vitest";
import { parseOptions } from "../src/options.js";

const ADDRESS = "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k";

describe("parseOptions", () => {
  it("reads the options of register", () => {
    expect(parseOptions(["--address", ADDRESS, "--out", "keys/shop"], ["address", "out"])).toEqual({ index: 0, address: ADDRESS, out: "keys/shop", card: undefined });
    expect(parseOptions(["--address", ADDRESS, "--out", "k", "--index", "2"], ["address", "out"]).index).toBe(2);
  });

  it("accepts a 0x address too", () => {
    expect(parseOptions(["--address", "0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B"], ["address"]).address).toMatch(/^0x/);
  });

  it("refuses a missing, repeated, unknown or valueless option in plain words", () => {
    expect(() => parseOptions(["--address", ADDRESS], ["address", "out"])).toThrow("--out is required");
    expect(() => parseOptions([], ["address"])).toThrow("--address is required");
    expect(() => parseOptions(["--address", ADDRESS, "--address", ADDRESS], ["address"])).toThrow("given twice");
    expect(() => parseOptions(["--mnemonic", "x"], ["address"])).toThrow('know the option "--mnemonic"');
    expect(() => parseOptions(["--address"], ["address"])).toThrow("needs a value");
    expect(() => parseOptions(["--address", "--out", "x"], ["address"])).toThrow("needs a value");
  });

  it("refuses an address that isn't one, and an index that isn't a whole number", () => {
    expect(() => parseOptions(["--address", "hello"], ["address"])).toThrow("QoreChain address");
    expect(() => parseOptions(["--address", ADDRESS, "--index", "-1"], ["address"])).toThrow("--index");
    expect(() => parseOptions(["--address", ADDRESS, "--index", "1.5"], ["address"])).toThrow("--index");
    expect(() => parseOptions(["--address", ADDRESS, "--index", "2147483648"], ["address"])).toThrow("--index");
  });
});
