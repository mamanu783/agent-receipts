import { describe, expect, it } from "vitest";
import { parseRegistryLocation } from "../src/network.js";

const generated = (address: string) => `export const REGISTRY_CHAIN_ID = 9800 as const;
export const REGISTRY_ADDRESS: \`0x\${string}\` | undefined = ${address};
export const REGISTRY_DEPLOY_BLOCK = 11100999n;
export const REGISTRY_ABI = [] as const;`;

describe("parseRegistryLocation", () => {
  it("reads the address and the deployment block from the generated file", () => {
    expect(parseRegistryLocation(generated('"0x00000000000000000000000000000000000000a1"'))).toEqual({
      address: "0x00000000000000000000000000000000000000a1",
      deployBlock: 11100999n,
    });
  });

  it("says the registry isn't deployed rather than using a zero address", () => {
    expect(() => parseRegistryLocation(generated("undefined"))).toThrow("isn't deployed yet");
  });
});
