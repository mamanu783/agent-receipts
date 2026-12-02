import { UQOR_PER_QOR } from "./network.js";

/** 1,300,000 uqor → "1.3". At most six decimals, no trailing zeros. */
export function formatQor(uqor: bigint): string {
  const whole = uqor / UQOR_PER_QOR;
  const fraction = (uqor % UQOR_PER_QOR).toString().padStart(6, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : `${whole}`;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Unix seconds → "Fri 4 Dec at 18:00 UTC". */
export function formatUtc(seconds: bigint): string {
  const d = new Date(Number(seconds) * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} at ${hh}:${mm} UTC`;
}
