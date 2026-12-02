import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Where a run's progress is kept, so a second run never pays twice. Ignored by git. */
const RUNS = new URL("../runs/", import.meta.url).pathname;

export interface RunState {
  orderId: string;
  mandateFile: string;
  cartFile: string;
  exceeded: boolean;
  paymentTx?: string;
  orderTx?: string;
  orderBlock?: string;
  actions: { step: string; detail: string }[];
}

const ORDER_ID = /^0x[0-9a-f]{64}$/;

export function stateFile(orderId: string): string {
  if (!ORDER_ID.test(orderId)) throw new Error("That order id is not valid.");
  return join(RUNS, `${orderId}.json`);
}

export function saveState(state: RunState): void {
  if (!existsSync(RUNS)) mkdirSync(RUNS, { recursive: true, mode: 0o700 });
  const file = stateFile(state.orderId);
  writeFileSync(file, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
}

export function loadState(orderId: string): RunState {
  const file = stateFile(orderId);
  if (!existsSync(file)) throw new Error("There is no saved run for that order id.");
  return JSON.parse(readFileSync(file, "utf8")) as RunState;
}
