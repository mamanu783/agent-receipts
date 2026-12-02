import { parseAddress } from "@qorechain/qoresign";
import { writeFileSync } from "node:fs";
import type { Address, Hex } from "viem";
import { agentAccount } from "./account.js";
import { readCards, sealAndAnchor } from "./anchor.js";
import { buildBundle } from "./bundle.js";
import { readCart } from "./cart.js";
import { chainNow } from "./chainTime.js";
import { readConfirmation } from "./confirmation.js";
import { readJsonFile } from "./files.js";
import { breakOfMandate, checkMandate, type MandateFile } from "./mandate.js";
import { REST } from "./network.js";
import type { BuyOptions } from "./options.js";
import { memoFor, newOrderId, orderCost, placeOrder, checkOrder, waitConfirmed } from "./order.js";
import { pay, PAYMENT_GAS, readPayment } from "./payment.js";
import { REGISTRY_ABI, costInUqor, publicClient, registryAddress } from "./registry.js";
import { accountSigner } from "./signer.js";
import { ensureWindow } from "./window.js";
import { loadState, saveState, stateFile, type RunState } from "./state.js";
import { formatQor } from "./units.js";

/** Gas the anchor is allowed in the window: about 1 million for a 20 KB receipt, with room to spare. */
const ANCHOR_GAS_ALLOWANCE = 1_800_000n;

/** Runs one purchase from the mandate to the anchored receipt. Each step is saved so a second run never pays twice. */
export async function buy(options: BuyOptions, log: (line: string) => void = console.log): Promise<void> {
  const account = await agentAccount();
  const agent = account.evm as Address;
  const registry = registryAddress();
  const mandateFile = readJsonFile(options.mandate, "mandate") as MandateFile;
  const cart = readCart(readJsonFile(options.cart, "cart"));
  const resumed = options.resume ? loadState(options.resume) : undefined;
  const actions = resumed?.actions ?? [];
  const note = (step: string, detail: string) => { actions.push({ step, detail }); log(`${step}: ${detail}`); };

  const now = await chainNow();
  const fields = await checkMandate(mandateFile, { registry, agent, now });
  note("mandate-checked", `signed by ${mandateFile.shopper}, ${formatQor(fields.maxAmount)} QOR for ${fields.category}`);
  const broken = breakOfMandate(fields, mandateFile.shops, { shop: cart.shop, category: cart.category, total: cart.total });
  let exceeded = resumed?.exceeded ?? false;
  if (broken) {
    if (broken.rule !== "maximum" || !options.exceed) throw new Error(broken.message);
    exceeded = true;
    note("mandate-maximum-skipped", `--exceed was given: ${broken.message}`);
  }

  const parties = [
    { role: "shopper", address: fields.shopper as Address },
    { role: "shop", address: cart.shop },
    { role: "payment provider", address: cart.provider },
  ];
  const shopKey = await publicClient.readContract({ address: registry, abi: REGISTRY_ABI, functionName: "shopKeyHash", args: [cart.shop] });
  if (/^0x0+$/.test(shopKey)) throw new Error("This shop isn't registered, so it can't confirm orders.");
  const recipientsBefore = await readCards(parties);
  note("cards-found", `${recipientsBefore.length} parties have published a card`);

  const signer = accountSigner(account, PAYMENT_GAS);
  const orderId = (resumed?.orderId ?? newOrderId(agent)) as Hex;
  const state: RunState = resumed ?? { orderId, mandateFile: options.mandate, cartFile: options.cart, exceeded, actions };
  state.exceeded = exceeded;
  const shopQor = parseAddress(cart.shop).bech32;

  stateFile(orderId); // the id must be usable before any money moves
  if (!state.paymentTx) {
    await checkOrder(agent, { orderId, shop: cart.shop, itemsHash: cart.itemsHash, amount: cart.total, paymentTx: `0x${"11".repeat(32)}` });
    state.paymentTx = await pay(signer, shopQor, cart.total, memoFor(orderId));
    note("payment-sent", `${formatQor(cart.total)} QOR to ${shopQor}, transaction ${state.paymentTx}`);
    saveState(state);
  }
  const payment = await readPayment(state.paymentTx);
  if (payment.to !== shopQor || payment.from !== account.cosmos || payment.amount !== cart.total.toString() || payment.memo !== memoFor(orderId)) {
    throw new Error("The payment on chain is not the one this order needs, so no order was placed.");
  }

  const order = { orderId, shop: cart.shop, itemsHash: cart.itemsHash, amount: cart.total, paymentTx: state.paymentTx as Hex };
  if (!state.orderTx) {
    const cost = await orderCost(agent, order);
    const maxFeePerGas = cost.maxFeePerGas;
    const window = await ensureWindow({
      rest: REST, account: signer, targets: [registry], blocks: 3000n, maxTxs: 4n,
      maxValueUqor: cost.uqor + costInUqor(ANCHOR_GAS_ALLOWANCE, maxFeePerGas),
      thresholds: { minBlocks: 200n, minTxs: 2n, minValueUqor: cost.uqor + costInUqor(ANCHOR_GAS_ALLOWANCE, maxFeePerGas) },
    });
    note("window", `${window.renewed ?? "kept"}: ${window.window.remainingBlocks} blocks, ${window.window.remainingTxs} transactions, ${window.window.remainingValue} uqor left, targets ${window.window.allowedTargets.join(",")}`);
    const placed = await placeOrder(account, order, cost);
    state.orderTx = placed.txHash;
    state.orderBlock = placed.block.toString();
    note("order-placed", `order ${orderId}, transaction ${placed.txHash}, block ${placed.block}`);
    saveState(state);
  }

  log(`Waiting up to ${options.waitSeconds} seconds for the shop to confirm order ${orderId}…`);
  if (!(await waitConfirmed(orderId, options.waitSeconds, log))) {
    saveState(state);
    throw new Error(`The shop hasn't confirmed yet. Run the same command again with --resume ${orderId} (nothing will be paid twice).`);
  }
  const confirmation = await readConfirmation(orderId, BigInt(state.orderBlock as string), cart.shop);
  note("confirmation-seen", `the shop confirmed in ${confirmation.txHash}`);

  const recipients = await readCards(parties);
  const bundle = buildBundle({
    mandate: { text: mandateFile.text, signature: mandateFile.signature, shopper: mandateFile.shopper, shops: mandateFile.shops },
    cart: { shop: cart.shop, category: cart.category, items: cart.items },
    actions: [...actions],
    confirmation,
    payment,
    orderId,
  });
  const cost = await orderCost(agent, order).catch(() => undefined);
  const maxFeePerGas = cost?.maxFeePerGas ?? (await publicClient.getGasPrice()) * 2n;
  await ensureWindow({
    rest: REST, account: signer, targets: [registry], blocks: 3000n, maxTxs: 4n,
    maxValueUqor: costInUqor(ANCHOR_GAS_ALLOWANCE, maxFeePerGas),
    thresholds: { minBlocks: 50n, minTxs: 1n, minValueUqor: costInUqor(ANCHOR_GAS_ALLOWANCE, maxFeePerGas) },
  });
  const anchored = await sealAndAnchor(account, orderId, bundle, recipients, maxFeePerGas);
  log(`Receipt anchored: bundle ${anchored.bundleHash}`);
  log(`Receipt text ${anchored.plaintextBytes} bytes, sealed to ${recipients.length} parties ${anchored.sealedBytes} bytes; anchor transaction ${anchored.txHash} in block ${anchored.block}, gas used ${anchored.gasUsed}.`);
  if (exceeded) log("This order went past the mandate on purpose (--exceed); the dispute centre will flag it.");
  writeFileSync(stateFile(orderId).replace(/\.json$/, ".receipt.json"), `${JSON.stringify({ orderId, bundleHash: anchored.bundleHash, anchorTx: anchored.txHash, paymentTx: state.paymentTx, orderTx: state.orderTx, plaintextBytes: anchored.plaintextBytes, sealedBytes: anchored.sealedBytes, gasUsed: anchored.gasUsed.toString() }, null, 2)}\n`, { mode: 0o600 });
}
