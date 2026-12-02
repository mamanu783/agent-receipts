import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePayment } from "../src/payment.js";

/** A real answer of the testnet's REST API for a payment between two script accounts. */
const answer = JSON.parse(readFileSync(new URL("./fixtures/payment-tx.json", import.meta.url), "utf8"));
const HASH = "F2591DCC604E2662EB1C31B6B8A6A284D125383F2917A54AF16EA3C7D41B579E";
const copy = () => structuredClone(answer);

describe("parsePayment", () => {
  it("reads sender, recipient, amount and memo from a successful bank send", () => {
    expect(parsePayment(answer, HASH)).toEqual({
      txHash: `0x${HASH.toLowerCase()}`,
      from: "qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k",
      to: "qor1g8dhrel05jk58dpj3hma23qsd20vqqh28jj6fy",
      amount: "10000",
      memo: "receipts:0x105207f0c5a938b81ed1a024d31bc728fdb01acffeaef022d4f4e1208e5f8e56",
    });
  });

  it("accepts the hash in any case and with a 0x prefix", () => {
    expect(parsePayment(answer, `0x${HASH.toLowerCase()}`).amount).toBe("10000");
  });

  it("refuses an answer for another transaction", () => {
    expect(() => parsePayment(answer, "00".repeat(32))).toThrow("different transaction");
  });

  it("refuses a failed transaction", () => {
    const a = copy();
    a.tx_response.code = 5;
    expect(() => parsePayment(a, HASH)).toThrow("failed on chain");
  });

  it("refuses a transaction with more than one message or another kind of message", () => {
    const two = copy();
    two.tx.body.messages.push(two.tx.body.messages[0]);
    expect(() => parsePayment(two, HASH)).toThrow("single bank transfer");
    const vote = copy();
    vote.tx.body.messages[0]["@type"] = "/cosmos.gov.v1.MsgVote";
    expect(() => parsePayment(vote, HASH)).toThrow("single bank transfer");
  });

  it("refuses a transfer of anything but one coin of QOR", () => {
    const other = copy();
    other.tx.body.messages[0].amount[0].denom = "ufoo";
    expect(() => parsePayment(other, HASH)).toThrow("single transfer of QOR");
    const split = copy();
    split.tx.body.messages[0].amount.push({ denom: "uqor", amount: "1" });
    expect(() => parsePayment(split, HASH)).toThrow("single transfer of QOR");
  });

  it("refuses an answer that has no transaction", () => {
    expect(() => parsePayment({}, HASH)).toThrow("could not be read");
    expect(() => parsePayment(null, HASH)).toThrow("could not be read");
  });
});
