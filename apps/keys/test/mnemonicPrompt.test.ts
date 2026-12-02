import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { cleanMnemonic, promptMnemonic } from "../src/mnemonicPrompt.js";

const PHRASE = "test test test test test test test test test test test junk";

describe("promptMnemonic", () => {
  it("reads the first line of piped input", async () => {
    expect(await promptMnemonic(Readable.from([`${PHRASE}\nsecond line\n`]))).toBe(PHRASE);
  });

  it("tidies spaces and capitals", () => {
    expect(cleanMnemonic(`  ${PHRASE.toUpperCase().replace(/ /g, "   ")}  `)).toBe(PHRASE);
  });

  it("refuses text that is not a recovery phrase without repeating it", async () => {
    for (const bad of ["", "one two three", `${PHRASE} extra`, "test ".repeat(11) + "j4nk", "hello\n"]) {
      const error = await promptMnemonic(Readable.from([bad])).catch((e: Error) => e);
      expect((error as Error).message).toBe("That doesn't look like a recovery phrase: it should be 12 to 24 lowercase words.");
      expect((error as Error).message).not.toContain("one two");
    }
  });
});
