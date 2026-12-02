import { describe, expect, it } from "vitest";
import { BaseError, ContractFunctionRevertedError } from "viem";
import { explainRevert } from "../src/refusals.js";

const revert = (errorName: string) => {
  const inner = Object.create(ContractFunctionRevertedError.prototype, { data: { value: { errorName } } });
  const outer = Object.create(BaseError.prototype);
  outer.walk = (fn: (e: unknown) => boolean) => (fn(inner) ? inner : null);
  return outer;
};

describe("explainRevert", () => {
  it("turns the registry's errors into plain sentences", () => {
    expect(explainRevert(revert("ShopNotRegistered"))).toBe("This shop isn't registered, so it can't confirm orders.");
    expect(explainRevert(revert("NoCard"))).toBe("A party hasn't published an encryption card yet.");
    expect(explainRevert(revert("BadOrderId"))).toBe("That order id doesn't belong to this agent.");
  });

  it("does not show a raw error name for one it doesn't know", () => {
    expect(explainRevert(revert("Whatever"))).toBe("The receipts contract refused this.");
  });

  it("does not call a network failure a refusal", () => {
    expect(explainRevert(new Error("fetch failed"))).toBe("The testnet didn't accept this. Try again in a moment.");
  });
});
