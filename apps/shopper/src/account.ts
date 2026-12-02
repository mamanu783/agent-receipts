import { deriveUnifiedAccount, type UnifiedAccount } from "@qorechain/sdk";

/** The agent's own account, from the recovery phrase in its local `.env`. It is not the shopper's account. */
export async function agentAccount(env: Record<string, string | undefined> = process.env): Promise<UnifiedAccount> {
  const mnemonic = env.AGENT_MNEMONIC?.trim();
  if (!mnemonic) throw new Error("AGENT_MNEMONIC is not set. Put the agent's own recovery phrase in apps/shopper/.env.");
  return deriveUnifiedAccount(mnemonic, 0);
}
