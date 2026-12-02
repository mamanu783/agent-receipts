import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, type UnifiedAccount } from "@qorechain/sdk";
import { CHAIN_ID, REST, RPC } from "./network.js";

/** uqor per unit of gas, the SDK's default price. */
const GAS_PRICE_UQOR = 0.15;

export interface NativeMessage {
  typeUrl: string;
  value: unknown;
}

/** A signer that signs and broadcasts native transactions for one account. */
export interface NativeSigner {
  /** The account's `qor1…` address. */
  address: string;
  signAndBroadcast(messages: readonly NativeMessage[], memo?: string): Promise<{ code: number; transactionHash: string }>;
}

/**
 * Signs native transactions hybrid (secp256k1 + ML-DSA-87) with the account's own keys. The fee is charged on the
 * gas limit, so `gas` should be close to what the transaction uses.
 */
export function accountSigner(account: UnifiedAccount, gas = 300_000): NativeSigner {
  const signer = new EthNativeSigner(account, { signMode: "hybrid", rest: REST });
  return {
    address: account.cosmos,
    async signAndBroadcast(messages, memo) {
      const res = await fetch(`${REST}/cosmos/auth/v1beta1/accounts/${account.cosmos}`);
      if (!res.ok) throw new Error(`Could not read ${account.cosmos} from the chain (HTTP ${res.status}).`);
      const body = (await res.json()) as { account: { account_number?: string; sequence?: string; base_account?: { account_number: string; sequence: string } } };
      const base = body.account.base_account ?? body.account;
      const transport = await StargateClient.connect(RPC);
      try {
        return await signer.signAndBroadcast(transport, {
          chainId: CHAIN_ID,
          accountNumber: BigInt(base.account_number ?? 0),
          sequence: BigInt(base.sequence ?? 0),
          messages: messages as never,
          memo,
          fee: { amount: [{ denom: "uqor", amount: String(Math.ceil(gas * GAS_PRICE_UQOR)) }], gas: String(gas) },
        });
      } finally {
        transport.disconnect();
      }
    },
  };
}
