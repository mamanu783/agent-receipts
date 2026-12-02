import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ensurePrivateDir, writeCardFile, writeKeyFile } from "../src/files.js";

const mode = (path: string) => (statSync(path).mode & 0o777).toString(8);
const fresh = () => join(mkdtempSync(join(tmpdir(), "keys-")), "out");

describe("key files", () => {
  it("creates the folder for its owner only and the key file readable by its owner only", () => {
    const dir = fresh();
    ensurePrivateDir(dir);
    const path = writeKeyFile(dir, "a.sealkey.json", '{"seed":"x"}\n');
    expect(mode(dir)).toBe("700");
    expect(mode(path)).toBe("600");
    expect(readFileSync(path, "utf8")).toBe('{"seed":"x"}\n');
  });

  it("writes the same key file again without complaint and tightens its mode", () => {
    const dir = fresh();
    ensurePrivateDir(dir);
    const path = writeKeyFile(dir, "a.sealkey.json", "same\n");
    expect(writeKeyFile(dir, "a.sealkey.json", "same\n")).toBe(path);
    expect(mode(path)).toBe("600");
  });

  it("never replaces a different key file", () => {
    const dir = fresh();
    ensurePrivateDir(dir);
    const path = writeKeyFile(dir, "a.sealkey.json", "old\n");
    expect(() => writeKeyFile(dir, "a.sealkey.json", "new\n")).toThrow("A different key file is already at");
    expect(readFileSync(path, "utf8")).toBe("old\n");
  });

  it("replaces the public card when the key was rotated", () => {
    const dir = fresh();
    ensurePrivateDir(dir);
    writeCardFile(dir, "old\n");
    const path = writeCardFile(dir, "new\n");
    expect(readFileSync(path, "utf8")).toBe("new\n");
  });

  it("leaves an existing folder's mode alone", () => {
    const dir = fresh();
    ensurePrivateDir(dir);
    writeFileSync(join(dir, "keep"), "x");
    ensurePrivateDir(dir);
    expect(mode(dir)).toBe("700");
  });
});
