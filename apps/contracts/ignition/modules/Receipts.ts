import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

/**
 * Deploys ReceiptRegistry. The deployer needs a registered ML-DSA-87 key and a live unscoped EVM
 * authorisation window first (pnpm window open); a window that lists contracts refuses a deploy.
 */
export default buildModule("Receipts", (m) => {
  const registry = m.contract("ReceiptRegistry");
  return { registry };
});
