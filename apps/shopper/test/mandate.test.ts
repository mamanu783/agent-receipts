import { describe, expect, it } from "vitest";
import { breakOfMandate, checkMandate, parseMandateText, shopsHash } from "../src/mandate.js";
import { toBase64 } from "@qorechain/qoresign";
import { AGENT, REGISTRY, SHOP, shopperAccount, signedMandate } from "./helpers.js";

const rest = "https://rest.test";

describe("mandate text", () => {
  it("reads every field of a well-formed mandate", async () => {
    const { file } = await signedMandate({ max: 1_000_000n, category: "groceries" });
    const f = parseMandateText(file.text);
    expect(f).toMatchObject({ registry: REGISTRY, agent: AGENT, maxAmount: 1_000_000n, category: "groceries", expiry: 4_000_000_000n, nonce: 1n });
    expect(f.shopsHash).toBe(shopsHash([SHOP]));
  });

  it("refuses text that is not the mandate format", () => {
    const base = "receipts-v1|mandate|9800|0x00000000000000000000000000000000000000a1|0x00000000000000000000000000000000000000b1|0x00000000000000000000000000000000000000b3|1|groceries|0x" + "cd".repeat(32) + "|2|3";
    expect(() => parseMandateText(base)).not.toThrow();
    for (const bad of [
      base.replace("receipts-v1", "other-v1"),
      base.replace("|mandate|", "|confirm|"),
      base.replace("|9800|", "|1|"),
      base + "|extra",
      base.replace("|groceries|", "|Groc|eries|"),
      base.replace("|1|groceries", "|01|groceries"),
      base.replace("|groceries|", "|Groceries|"),
    ]) expect(() => parseMandateText(bad)).toThrow(/mandate format/);
  });

  it("hashes the approved shops in a fixed order", () => {
    expect(shopsHash([SHOP.toUpperCase().replace("0X", "0x"), "0x00000000000000000000000000000000000000b9"])).toBe(
      shopsHash(["0x00000000000000000000000000000000000000b9", SHOP]),
    );
  });
});

describe("checkMandate", () => {
  const checks = (now = 1_800_000_000n, fetchImpl?: typeof fetch) => ({ registry: REGISTRY, agent: AGENT, now, rest, fetch: fetchImpl });

  it("accepts a mandate the shopper signed", async () => {
    const { file, fakeFetch } = await signedMandate();
    const fields = await checkMandate(file, checks(undefined, fakeFetch));
    expect(fields.maxAmount).toBe(1_000_000n);
  });

  it("refuses a changed text with the signature message", async () => {
    const { file, fakeFetch } = await signedMandate();
    const changed = { ...file, text: file.text.replace("|1000000|", "|9000000|") };
    await expect(checkMandate(changed, checks(undefined, fakeFetch))).rejects.toThrow("This mandate wasn't signed by the shopper's registered key.");
  });

  it("refuses a signature from a key the chain doesn't know", async () => {
    const { file } = await signedMandate();
    const empty = (async () => Response.json({ found: false, account: null })) as unknown as typeof fetch;
    await expect(checkMandate(file, checks(undefined, empty))).rejects.toThrow("This mandate wasn't signed by the shopper's registered key.");
  });

  it("refuses a signing key whose ownership was never proven", async () => {
    const { file } = await signedMandate();
    const { account } = await shopperAccount();
    const unproven = (async () => Response.json({ found: true, account: { address: account.cosmos, public_key: toBase64(account.pqc.publicKey), algorithm_id: 1, key_type: "hybrid", possession_proven: false } })) as unknown as typeof fetch;
    await expect(checkMandate(file, checks(undefined, unproven))).rejects.toThrow("This mandate wasn't signed by the shopper's registered key.");
  });

  it("says the testnet isn't answering instead of calling the signature bad", async () => {
    const { file } = await signedMandate();
    const down = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    await expect(checkMandate(file, checks(undefined, down))).rejects.toThrow("The testnet isn't answering");
  });

  it("refuses an expired mandate and names when it expired", async () => {
    const { file, fakeFetch } = await signedMandate({ expiry: 1_700_000_000n });
    await expect(checkMandate(file, checks(1_800_000_000n, fakeFetch))).rejects.toThrow(/This mandate expired on \w{3} \d+ \w{3} at \d\d:\d\d UTC\./);
  });

  it("refuses a mandate for another contract, another agent or another approved list", async () => {
    const other = await signedMandate({ registry: "0x00000000000000000000000000000000000000c1" });
    await expect(checkMandate(other.file, checks(undefined, other.fakeFetch))).rejects.toThrow("different receipts contract");
    const agent = await signedMandate({ agent: "0x00000000000000000000000000000000000000c2" });
    await expect(checkMandate(agent.file, checks(undefined, agent.fakeFetch))).rejects.toThrow("different agent");
    const list = await signedMandate();
    await expect(checkMandate({ ...list.file, shops: [SHOP, "0x00000000000000000000000000000000000000c3"] }, checks(undefined, list.fakeFetch))).rejects.toThrow("approved shop list");
  });
});

describe("breakOfMandate", () => {
  const fields = parseMandateText(
    `receipts-v1|mandate|9800|${REGISTRY}|0x00000000000000000000000000000000000000b1|${AGENT}|1000000|groceries|0x${"cd".repeat(32)}|4000000000|1`,
  );
  const cart = (over: Partial<{ shop: string; category: string; total: bigint }> = {}) => ({ shop: SHOP, category: "groceries", total: 800_000n, ...over });

  it("finds nothing wrong with a purchase inside the mandate", () => {
    expect(breakOfMandate(fields, [SHOP], cart())).toBeUndefined();
    expect(breakOfMandate(fields, [SHOP], cart({ total: 1_000_000n }))).toBeUndefined();
  });

  it("says by how much the maximum was exceeded", () => {
    expect(breakOfMandate(fields, [SHOP], cart({ total: 1_300_000n }))).toEqual({ rule: "maximum", message: "The agent exceeded the mandate by 0.3 QOR." });
  });

  it("names a shop that isn't approved and a category the mandate doesn't allow", () => {
    expect(breakOfMandate(fields, [SHOP], cart({ shop: "0x00000000000000000000000000000000000000d1" }))?.rule).toBe("shop");
    expect(breakOfMandate(fields, [SHOP], cart({ category: "electronics" }))?.rule).toBe("category");
  });
});
