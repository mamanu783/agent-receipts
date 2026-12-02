import { describe, expect, it } from "vitest";
import { memoFor, newOrderId } from "../src/order.js";
import { stateFile } from "../src/state.js";

const AGENT = "0x703275c6B27D08a9f10F84516C4cd9Ae786b84C8";

describe("newOrderId", () => {
  it("starts with the agent's address, in lowercase, and is 32 bytes", () => {
    const id = newOrderId(AGENT);
    expect(id).toMatch(/^0x[0-9a-f]{64}$/);
    expect(id.startsWith(AGENT.toLowerCase())).toBe(true);
  });

  it("is different every time", () => {
    expect(newOrderId(AGENT)).not.toBe(newOrderId(AGENT));
  });

  it("can always be saved, so a run never pays for an id it cannot keep", () => {
    expect(() => stateFile(newOrderId(AGENT))).not.toThrow();
    expect(() => stateFile("0xABC")).toThrow("not valid");
  });

  it("names the order in the payment memo", () => {
    const id = newOrderId(AGENT);
    expect(memoFor(id)).toBe(`receipts:${id}`);
  });
});
