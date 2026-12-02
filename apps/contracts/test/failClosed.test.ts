import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { stringToHex, type Hex } from "viem";
import { PQC_KEY_STATUS as PQC_KEY_STATUS_ADDRESS, PQC_VERIFY as PQC_VERIFY_ADDRESS, createSigner, installPqcDoubles } from "./pqcKit.js";

const DUMMY_SIGNATURE = `0x${"11".repeat(4627)}` as Hex;
const deadlineAfter = async (viem: Awaited<ReturnType<typeof network.create>>["viem"]) =>
  (await (await viem.getPublicClient()).getBlock()).timestamp + 1800n;

describe("ReceiptRegistry fails closed when the PQC precompiles are inactive", async () => {
  it("refuses a shop registration when pqcKeyStatus returns no data", async () => {
    const { viem } = await network.create();
    const [, shop] = await viem.getWalletClients();
    const registry = await viem.deployContract("ReceiptRegistry");
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.registerShop([shop.account.address, 1n, await deadlineAfter(viem), DUMMY_SIGNATURE], { account: shop.account }),
      registry,
      "PrecompileInactive",
      [PQC_KEY_STATUS_ADDRESS],
    );
    assert.equal(await registry.read.usedNonce([shop.account.address, 1n]), false);
    assert.equal(await registry.read.shopKeyHash([shop.account.address]), `0x${"0".repeat(64)}`);
  });

  it("refuses a confirmation when pqcVerify returns no data, and leaves the order unconfirmed", async () => {
    const { viem, provider } = await network.create();
    await installPqcDoubles(provider);
    const [deployer, shop, agent] = await viem.getWalletClients();
    const key = await createSigner({ writer: deployer, account: shop.account.address, seed: new Uint8Array(32).fill(5) });
    const registry = await viem.deployContract("ReceiptRegistry");
    const dl = await deadlineAfter(viem);
    const sig = await key.sign("qorechain-diana", await registry.read.shopText([shop.account.address, 1n, dl]));
    await registry.write.registerShop([shop.account.address, 1n, dl, sig.signatureHex], { account: shop.account });
    const id = `0x${agent.account.address.slice(2)}${"00".repeat(11)}01` as Hex;
    const items = stringToHex("items", { size: 32 });
    await registry.write.placeOrder([id, shop.account.address, items, 5n, items], { account: agent.account });

    await provider.request({ method: "hardhat_setCode", params: [PQC_VERIFY_ADDRESS, "0x"] });
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.confirmOrder([id, 5n, items, 2n, dl, DUMMY_SIGNATURE], { account: shop.account }),
      registry,
      "PrecompileInactive",
      [PQC_VERIFY_ADDRESS],
    );
    assert.equal((await registry.read.orders([id]))[2], false);
    assert.equal(await registry.read.usedNonce([shop.account.address, 2n]), false);
  });
});
