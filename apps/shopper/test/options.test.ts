import { describe, expect, it } from "vitest";
import { parseBuyOptions } from "../src/options.js";

describe("parseBuyOptions", () => {
  it("reads the files, the exceed flag, the wait and the resume id", () => {
    expect(parseBuyOptions(["--mandate", "m.json", "--cart", "c.json"])).toEqual({ mandate: "m.json", cart: "c.json", exceed: false, waitSeconds: 900, resume: undefined });
    expect(parseBuyOptions(["--cart", "c", "--mandate", "m", "--exceed", "--wait", "30", "--resume", "0xab"])).toMatchObject({ exceed: true, waitSeconds: 30, resume: "0xab" });
  });

  it("refuses what it does not know or cannot use", () => {
    expect(() => parseBuyOptions(["--mandate", "m"])).toThrow("Both --mandate <file> and --cart <file>");
    expect(() => parseBuyOptions(["--mandate", "m", "--cart", "c", "--force"])).toThrow('know the option "--force"');
    expect(() => parseBuyOptions(["--mandate", "--cart", "c"])).toThrow("needs a value");
    expect(() => parseBuyOptions(["--mandate", "a", "--mandate", "b", "--cart", "c"])).toThrow("given twice");
    expect(() => parseBuyOptions(["--mandate", "m", "--cart", "c", "--exceed", "--exceed"])).toThrow("given twice");
    expect(() => parseBuyOptions(["--mandate", "m", "--cart", "c", "--wait", "-1"])).toThrow("--wait");
    expect(() => parseBuyOptions(["--mandate", "m", "--cart", "c", "--wait", "1.5"])).toThrow("--wait");
  });
});
