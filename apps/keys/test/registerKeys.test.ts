import { describe, expect, it } from "vitest";
import { registerKeys } from "../src/registerKeys.js";

const PHRASE = "test test test test test test test test test test test junk";

describe("registerKeys", () => {
  it("stops before sending anything when the phrase gives another account than the one named", async () => {
    const error = await registerKeys({ mnemonic: PHRASE, index: 0, expectedAddress: "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k" }).catch((e: Error) => e);
    expect((error as Error).message).toMatch(/^The recovery phrase gives qor1\w+ at index 0, not qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k\.$/);
    expect((error as Error).message).not.toContain("junk");
  });

  it("refuses an address that is not one", async () => {
    await expect(registerKeys({ mnemonic: PHRASE, index: 0, expectedAddress: "hello" })).rejects.toThrow();
  });
});
