import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { stringToHex, toHex, type Hex } from "viem";
import { PQC_KEY_STATUS, PQC_VERIFY, createSigner, installPqcDoubles } from "./pqcKit.js";

const CHAIN = "qorechain-diana";
const GOOD_TEXT = "receipts-v1|probe|9800|1";

async function setup() {
  const { viem, provider } = await network.create();
  await installPqcDoubles(provider);
  const [deployer, account, other] = await viem.getWalletClients();
  const key = await createSigner({ writer: deployer, account: account.account.address, seed: new Uint8Array(32).fill(7) });
  const harness = await viem.deployContract("PqcHarness");
  const check = (text: string, sig: Hex, signer = account.account.address) => harness.read.verify([signer, CHAIN, stringToHex(text), sig]);
  return { viem, provider, harness, key, account, other, check, deployer };
}

describe("Pqc.verify", async () => {
  it("accepts a real ML-DSA-87 signature over the bytes QoreX signs and returns the key's hash", async () => {
    const { key, check } = await setup();
    const sig = await key.sign(CHAIN, GOOD_TEXT);
    assert.equal(await check(GOOD_TEXT, sig.signatureHex), key.keyHash);
  });

  it("refuses a signature of the wrong length", async () => {
    const { harness, account } = await setup();
    await assert.rejects(harness.read.verify([account.account.address, CHAIN, stringToHex(GOOD_TEXT), "0x1234"]), /BadSignatureLength/);
  });

  it("refuses a text that starts with another QoreChain signing domain", async () => {
    const { key, check } = await setup();
    const sig = await key.sign(CHAIN, "qorechain-pqc-hybrid-v2 anything");
    await assert.rejects(check("qorechain-pqc-hybrid-v2 anything", sig.signatureHex), /ReservedPrefix/);
    const near = await key.sign(CHAIN, "qorechai-x");
    assert.equal(typeof (await check("qorechai-x", near.signatureHex)), "string");
  });

  it("refuses a signer with no registered key, a different algorithm and a key without proof of possession", async () => {
    const { key, check, account, other } = await setup();
    const sig = await key.sign(CHAIN, GOOD_TEXT);
    await assert.rejects(check(GOOD_TEXT, sig.signatureHex, other.account.address), /KeyNotRegistered/);
    await key.setStatus({ algorithmId: 2 });
    await assert.rejects(check(GOOD_TEXT, sig.signatureHex), /UnsupportedAlgorithm/);
    await key.setStatus({ possessionProven: false });
    await assert.rejects(check(GOOD_TEXT, sig.signatureHex), /PossessionNotProven/);
    await key.setStatus({ registered: false });
    await assert.rejects(check(GOOD_TEXT, sig.signatureHex), /KeyNotRegistered/);
    void account;
  });

  it("refuses a signature that does not verify: another text, another chain, another key", async () => {
    const { key, check, harness, account } = await setup();
    const sig = await key.sign(CHAIN, GOOD_TEXT);
    await assert.rejects(check("receipts-v1|probe|9800|2", sig.signatureHex), /BadSignature/);
    await assert.rejects(harness.read.verify([account.account.address, "qorechain-other", stringToHex(GOOD_TEXT), sig.signatureHex]), /BadSignature/);
    await key.setStatus({ pubkey: toHex(new Uint8Array(2592).fill(9)) });
    await assert.rejects(check(GOOD_TEXT, sig.signatureHex), /BadSignature/);
  });

  it("fails closed when a precompile returns no data or reverts", async () => {
    const { key, check, provider, viem } = await setup();
    const sig = await key.sign(CHAIN, GOOD_TEXT);
    await provider.request({ method: "hardhat_setCode", params: [PQC_VERIFY, "0x"] });
    await assert.rejects(check(GOOD_TEXT, sig.signatureHex), (e: Error) => e.message.includes("PrecompileInactive") && e.message.toLowerCase().includes(PQC_VERIFY.slice(2)));
    const reverting = await viem.deployContract("PqcRevertingDouble");
    const code = (await (await viem.getPublicClient()).getCode({ address: reverting.address })) as Hex;
    await provider.request({ method: "hardhat_setCode", params: [PQC_VERIFY, code] });
    await assert.rejects(check(GOOD_TEXT, sig.signatureHex), /PrecompileCallFailed/);
    await provider.request({ method: "hardhat_setCode", params: [PQC_KEY_STATUS, "0x"] });
    await assert.rejects(check(GOOD_TEXT, sig.signatureHex), /PrecompileInactive/);
  });

  it("gives the proven key's hash, and refuses an account whose key is not usable", async () => {
    const { key, harness, account, other } = await setup();
    assert.equal(await harness.read.provenKeyHash([account.account.address]), key.keyHash);
    await assert.rejects(harness.read.provenKeyHash([other.account.address]), /KeyNotRegistered/);
  });
});

describe("SignedText", async () => {
  it("writes lowercase addresses and 32-byte values, decimal numbers and `|` between fields", async () => {
    const { harness } = await setup();
    const [a, b, n, joined] = await harness.read.format([
      "0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B",
      `0x${"AB".repeat(32)}`,
      1796200000n,
      ["receipts-v1", "x", "9800"],
    ]);
    assert.equal(a, "0x2c4bb95e77abf9672bb94e406cdccade68f8e35b");
    assert.equal(b, `0x${"ab".repeat(32)}`);
    assert.equal(n, "1796200000");
    assert.equal(joined, "receipts-v1|x|9800");
    assert.equal((await harness.read.format(["0x0000000000000000000000000000000000000000", `0x${"0".repeat(64)}`, 0n, []]))[3], "");
  });
});
