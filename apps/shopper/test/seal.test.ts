import { describe, expect, it } from "vitest";
import { sealToParties } from "../src/seal.js";

const base = { rest: "https://rest.invalid", chainId: "qorechain-diana", purpose: "agent-receipts/v1", recipients: [{ address: "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k", card: {} as never }], plaintext: new Uint8Array(10), maxBytes: 100 };

describe("sealToParties", () => {
  it("refuses a purpose that is not <app>/v<n>", async () => {
    for (const purpose of ["agent-receipts", "agent-receipts/v0", "a b/v1", "/v1", "x".repeat(121) + "/v1"]) await expect(sealToParties({ ...base, purpose })).rejects.toThrow("The purpose must look like");
  });

  it("refuses a receipt over the limit before doing any work, and a limit that is not a number of bytes", async () => {
    await expect(sealToParties({ ...base, plaintext: new Uint8Array(101) })).rejects.toThrow("the limit is 100 bytes");
    for (const maxBytes of [0, -1, 1.5, Number.NaN]) await expect(sealToParties({ ...base, maxBytes })).rejects.toThrow("maxBytes");
  });

  it("refuses an empty list of recipients", async () => {
    await expect(sealToParties({ ...base, recipients: [] })).rejects.toThrow("at least one recipient");
  });
});
