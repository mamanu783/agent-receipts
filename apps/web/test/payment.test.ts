import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePayment, readPayment } from "../src/chain/payment";
import { Unreachable } from "../src/chain/rest";

/** A real answer of the testnet's REST API for a payment between two script accounts. */
const answer = JSON.parse(readFileSync(new URL("./fixtures/payment-tx.json", import.meta.url), "utf8"));
const HASH = "F2591DCC604E2662EB1C31B6B8A6A284D125383F2917A54AF16EA3C7D41B579E";
const copy = () => structuredClone(answer);

describe("parsePayment", () => {
  it("reads sender, recipient, amount and memo", () => {
    expect(parsePayment(answer, HASH)).toMatchObject({ from: "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k", to: "qor1g8dhrel05jk58dpj3hma23qsd20vqqh28jj6fy", amount: "10000" });
  });

  it("refuses another transaction, a failed one, several messages and other denominations", () => {
    expect(() => parsePayment(answer, "00".repeat(32))).toThrow("different transaction");
    const failed = copy(); failed.tx_response.code = 5;
    expect(() => parsePayment(failed, HASH)).toThrow("failed on chain");
    const two = copy(); two.tx.body.messages.push(two.tx.body.messages[0]);
    expect(() => parsePayment(two, HASH)).toThrow("single bank transfer");
    const other = copy(); other.tx.body.messages[0].amount[0].denom = "ufoo";
    expect(() => parsePayment(other, HASH)).toThrow("single transfer of QOR");
  });
});

describe("readPayment", () => {
  it("reads it by hash", async () => {
    const f = (async (url: string) => (String(url).endsWith(HASH) ? Response.json(answer) : new Response("", { status: 404 }))) as unknown as typeof fetch;
    expect((await readPayment(`0x${HASH.toLowerCase()}`, { fetchImpl: f })).amount).toBe("10000");
  });

  it("is Unreachable when the node has no answer, never an empty payment", async () => {
    const f = (async () => new Response("", { status: 404 })) as unknown as typeof fetch;
    await expect(readPayment(HASH, { fetchImpl: f })).rejects.toBeInstanceOf(Unreachable);
  });

  it("refuses something that isn't a transaction hash before asking", async () => {
    await expect(readPayment("../../x")).rejects.toThrow("not a transaction hash");
  });
});
