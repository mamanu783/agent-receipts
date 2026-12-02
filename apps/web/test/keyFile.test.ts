import { sealSeedFromMnemonic, sealKeysFromSeed } from "@qorechain/qoreseal";
import { describe, expect, it } from "vitest";
import { KEY_FILE_KIND, keyFileFromSeed, keyFileName, keyFileText, keysFromKeyFile, parseKeyFile } from "../src/chain/keyFile";

const PHRASE = "test test test test test test test test test test test junk";
const ADDRESS = "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k";
const file = () => keyFileFromSeed({ address: ADDRESS, chainId: "qorechain-diana", index: 1, seed: sealSeedFromMnemonic({ mnemonic: PHRASE, index: 1 }) });

describe("key files", () => {
  it("hold only the seed and where it belongs, in a fixed order, and read back to the same file", () => {
    const f = file();
    const text = keyFileText(f);
    expect(Object.keys(JSON.parse(text))).toEqual(["kind", "version", "address", "chainId", "index", "seed"]);
    expect(parseKeyFile(text)).toEqual(f);
    expect(text).not.toContain(PHRASE.split(" ")[0] + " " + PHRASE.split(" ")[1]);
  });

  it("give exactly the encryption keys the seed gives, and the same file again from the same phrase and index", () => {
    const seed = sealSeedFromMnemonic({ mnemonic: PHRASE, index: 1 });
    expect(keysFromKeyFile(file()).mlkemPublicKey).toEqual(sealKeysFromSeed(seed).mlkemPublicKey);
    expect(file()).toEqual(file());
    expect(keyFileFromSeed({ address: ADDRESS, chainId: "qorechain-diana", index: 2, seed: sealSeedFromMnemonic({ mnemonic: PHRASE, index: 2 }) }).seed).not.toBe(file().seed);
  });

  it("are saved under the account's qor1 address, whichever form it was given in", () => {
    expect(keyFileName(ADDRESS)).toBe(`${ADDRESS}.sealkey.json`);
    expect(keyFileName("0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B")).toBe(`${ADDRESS}.sealkey.json`);
  });

  it("refuse a file with any other field, such as a recovery phrase", () => {
    expect(() => parseKeyFile({ ...file(), mnemonic: PHRASE })).toThrow("holds only kind, version, address, chainId, index, seed; this one also has mnemonic");
  });

  it("refuse what is not a key file: wrong kind, version, seed, index, chain or address", () => {
    const bad = (over: Record<string, unknown>) => expect(() => parseKeyFile({ ...file(), ...over })).toThrow();
    bad({ kind: "other" });
    bad({ version: 2 });
    bad({ seed: "ab".repeat(31) });
    bad({ seed: "AB".repeat(32) });
    bad({ index: -1 });
    bad({ index: 1.5 });
    bad({ index: 2 ** 31 });
    bad({ chainId: "bad chain!" });
    bad({ address: "0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B" });
    bad({ address: "nope" });
    expect(() => parseKeyFile("not json")).toThrow("not JSON");
    expect(() => parseKeyFile("[]")).toThrow("This is not a key file.");
    expect(() => parseKeyFile("null")).toThrow("This is not a key file.");
    expect(KEY_FILE_KIND).toBe("agent-receipts-key");
  });

  it("refuse a seed of the wrong length", () => {
    expect(() => keyFileFromSeed({ address: ADDRESS, chainId: "qorechain-diana", index: 0, seed: new Uint8Array(31) })).toThrow("32 bytes");
  });
});
