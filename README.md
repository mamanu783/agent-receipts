# Agent Receipts

> When an AI agent buys something, every party gets the same sealed, tamper-proof receipt, so disputes are settled with evidence.

Built for the QoreChain "Build Before Q-Day" fest, in the Encrypted Apps category. It runs on the QoreChain testnet (`qorechain-diana`, EVM chain id 9800). Everything here is test money and demo accounts.

## At a glance

| | |
|---|---|
| Live demo | [agent-receipts-nu.vercel.app](https://agent-receipts-nu.vercel.app) |
| Network | QoreChain testnet (`qorechain-diana`, EVM chain id 9800) |
| `ReceiptRegistry` | `0xC01d232314eF79E4dA7696B624F1AFaF47dBD182` |
| Wallet | QoreX |
| Code | Solidity contracts (Hardhat), React + Vite web app, command-line key tool and shopper agent |
| Licence | MIT |

## Contents

- [Quick start](#quick-start)
- [Command-line tools](#command-line-tools)
- [Why it exists](#why-it-exists)
- [Walkthrough](#walkthrough)
- [Under the hood](#under-the-hood)
- [On chain](#on-chain)
- [Tests and checks](#tests-and-checks)
- [Limits](#limits)
- [Thanks](#thanks)
- [Licence](#licence)

## Quick start

You need Node 22 and pnpm 11. Nothing outside this repository is needed: the code is built directly on QoreChain's official packages.

```bash
pnpm install          # esbuild's install script is the only one allowed (see pnpm-workspace.yaml)
pnpm test             # every package's tests
pnpm build            # type-checks the packages and builds the web app
pnpm dev              # the web app at http://localhost:5173
```

Open the web app in QoreX (on the testnet, with an account imported from a recovery phrase) or in a browser with the QoreX extension.

## Command-line tools

### The key tool

Each party runs this on its own computer. The recovery phrase is typed at a hidden prompt, held in memory and never saved.

```bash
# 1. Register your encryption key, and write your card and key file into a folder only you can read.
pnpm --filter keys start register --address qor1… --out ~/receipts-keys

# 2. Publish your card: from the web app's "Publish a card" page with QoreX,
#    or, for a party without QoreX (such as a payment provider), from the tool:
pnpm --filter keys start publish --address qor1… --card ~/receipts-keys/card.json

# 3. Check it.
pnpm --filter keys start status --address qor1…
```

`--index <n>` picks an account other than the first of your recovery phrase. The tool registers your signing key first if the account has none, then your ML-KEM-1024 key, in two transactions. It stops if your words don't give the `--address` you named.

#### Key files

- **What it holds:** a 32-byte encryption seed and nothing else (not your recovery phrase). Both of your encryption key pairs come from it. It is saved as `<qor1 address>.sealkey.json`, readable by you only.
- **Where it stays:** on your own device. The web app reads it in your browser and never uploads it. Whoever holds it can open everything sealed to your account's current key.
- **Making it again:** run `register` again with the same recovery phrase and index (it sends nothing if the key is already registered).
- **After a key rotation,** the old card stops being accepted for new receipts; old receipts still open with the old key file. The tool never replaces a different key file in the folder.

### The shopper agent

```bash
# a mandate (from the web app), and a cart:
pnpm --filter shopper start buy --mandate mandate.json --cart cart.json
# the demo's second order, which goes past the mandate and is flagged by the dispute centre:
pnpm --filter shopper start buy --mandate mandate.json --cart cart2.json --exceed
```

The agent has its own account: copy `apps/shopper/.env.example` to `.env` and put a new recovery phrase in `AGENT_MNEMONIC`, then fund its address with test QOR. It is not the shopper's account. A cart file looks like this (prices in uqor, 1 QOR = 1,000,000):

```json
{ "kind": "agent-receipts-cart", "version": 1, "shop": "0x…", "provider": "0x…", "category": "groceries",
  "items": [{ "name": "Rice 5 kg", "quantity": 2, "unitPrice": "300000" }] }
```

Each step is saved under `apps/shopper/runs/`, so `--resume <orderId>` continues a run without paying twice.

## Why it exists

Agent payments are launching faster than the rules for disputes:

- Chargebacks911 warns that agentic commerce is being deployed without the post-transaction dispute frameworks it needs ([The Paypers](https://thepaypers.com/fraud-and-fincrime/news/chargebacks911-warns-of-dispute-risk-gap-in-agentic-payments)).
- Worldpay says liability between merchant, issuer and agent platform is still largely unresolved ([Worldpay](https://worldpay.com/insights/articles/agentic-commerce-liability-is-still-being-written)).
- Checkout.com says merchants will need evidence that the agent operated within the user's mandate ([Checkout.com](https://checkout.com/blog/chargebacks-in-agentic-commerce-how-merchants-can-stay-ahead)).
- Others are working on agent mandates, and one thread notes that nobody signs them post-quantum, "and mandates are the part that has to last" ([Ethereum Magicians](https://ethereum-magicians.org/t/29421)). Agent Receipts credits that work and concentrates on the sealed, anchored evidence bundle rather than the mandate format.

A receipt has to stay valid evidence for the whole dispute window and beyond, and it holds personal data. So mandates and shop confirmations are signed with ML-DSA-87, and the receipt is sealed with ML-KEM-1024 + X25519, so it stays trustworthy and private after Q-Day.

## Walkthrough

1. **Set up.** The shopper, the shop and the payment provider each run the key tool and publish an encryption card.
2. **Give a mandate.** The shopper signs, in QoreX, what the agent may spend, on what, at which shops and until when.
3. **The agent buys.** A script with its own testnet account checks the mandate, pays the shop in QOR, records the order on chain and waits.
4. **The shop confirms.** The shop checks the payment on chain and confirms the order with its own ML-DSA-87 signature, which the contract verifies.
5. **The receipt is sealed.** The agent builds one bundle (mandate and signature, cart, action log, the shop's confirmation, the payment), seals it to all three parties and anchors its hash on chain, with the sealed bytes in the event.
6. **Disputes.** Any party opens the receipt in the browser with their key file. The app checks every signature, the payment and the anchor against the chain, then gives a hint: "The agent stayed within the mandate." or "The agent exceeded the mandate by 0.3 QOR."

An outsider sees only ciphertext. An edited receipt no longer matches the hash on chain.

### Step by step

| Part | What it is |
|---|---|
| `ReceiptRegistry` (contract) | Shops pin their signing key; parties publish cards; agents record orders; shops confirm them (the contract verifies the ML-DSA-87 signature with the `pqcVerify` and `pqcKeyStatus` precompiles); the agent or the shop anchors the sealed bundle. |
| Key tool (`apps/keys`) | Each party runs it on its own machine: registers its ML-KEM-1024 key, signs its recipient card, writes `card.json` and a key file. QoreX has no button for this yet. |
| Shopping agent (`apps/shopper`) | A Node script with its own account: checks the mandate, pays natively (hybrid-signed), places the order inside its own scoped EVM window, builds and seals the bundle, anchors it. |
| Web app (`apps/web`) | Landing page with a live proof from the chain, a public receipt page anyone can open without a key file (`/r/<receipt hash>`), mandate page, shop console, card page and dispute centre (`/disputes`, and `/disputes/<receipt hash>` for an opened receipt). Static files; no server. |

#### Post-quantum design

- Texts that people sign always start with `receipts-v1` and name the chain (9800), this contract, the signer, what is approved, a one-time number and, for the shop's two texts, a deadline. A signature for one contract, signer or action cannot be reused for another.
  - Shop: `receipts-v1|shop|9800|<registry>|<shop>|<nonce>|<deadline>`
  - Confirmation: `receipts-v1|confirm|9800|<registry>|<shop>|<orderId>|<amount>|<itemsHash>|<nonce>|<deadline>`
  - Mandate: `receipts-v1|mandate|9800|<registry>|<shopper>|<agent>|<maxAmount>|<category>|<shopsHash>|<expiry>|<nonce>`
- The receipt is sealed with QoreSeal in hybrid mode (ML-KEM-1024 + X25519) to each party's card, after the card is checked against the party's ML-DSA-87 and ML-KEM keys registered on chain. The sealing purpose is `agent-receipts/v1`.
- The bundle is canonical JSON (sorted keys, no spaces); its `keccak256` is the anchor. Opening happens on the user's device.
- The mandate is checked with `verifyMessageWithChain` (both signature layers against the shopper's registered key, with proof of possession). The shop's confirmation is checked with its ML-DSA-87 signature against the key it pinned, and the contract only marks an order confirmed after `pqcVerify` accepted it.

#### The checks in the dispute centre

Every fact is read again from the chain, never taken from the receipt: the anchor, the order and its confirmation, the mandate's signature, the shop's confirmation signature, the payment (payer, payee, amount and a memo naming this order), and the cart's hash. If the testnet doesn't answer, the check says it couldn't be made; it is never shown as a pass, and no verdict is given.

## Under the hood

The two template folders are the unmodified output of QoreChain's `create-qorechain-dapp` 0.14.0, run from `apps/`; our own files were added to them afterwards.

```bash
cd apps
npx create-qorechain-dapp@0.14.0 contracts --template hardhat --network testnet --package-manager pnpm --yes --no-install
npx create-qorechain-dapp@0.14.0 web --template viem-wagmi --network testnet --package-manager pnpm --yes --no-install
```

| Folder | What it is |
|---|---|
| `apps/contracts` | The `hardhat` template (Hardhat 3 with viem, Ignition, the EVM-window helper) with `contracts/receipts/ReceiptRegistry.sol`, its tests, the Ignition module and the scripts `checkPrecompiles.ts` and `exportAbi.ts`. The template's `Counter` files are left as they came. |
| `apps/web` | The `viem-wagmi` template (React, wagmi, RainbowKit, the QoreX wallet) with routes, the mandate page, the shop console, the card page and the dispute centre. |
| `apps/keys` | The key tool. |
| `apps/shopper` | The shopping agent. |

## On chain

| | 0x | qor1 |
|---|---|---|
| `ReceiptRegistry` | `0xC01d232314eF79E4dA7696B624F1AFaF47dBD182` | `qor1cqwjxgc5aau7fknkj6mzfud04arah5vzqy6cnf` |

Deployed in block 11,112,525 (transaction `0x5399dccf6a65e0e3c4c7616bca8226be4abdac01a5a2c9fa9edba1d911cb8c68`, 2,198,010 gas) by `0x2740B866C492C19D8Af61DB76F7811826c734E34` (`qor1yaqtsekyjtqemzhkrkmk77q3sfk8xn35xc4hwe`). The ABI and address are in `apps/web/src/chain/generated/contracts.ts`, written by `pnpm --filter contracts export:abi`.

The demo accounts (script accounts, all test money):

| Role | 0x | qor1 |
|---|---|---|
| Shopper | `0x2c4BB95E77AbF9672bB94e406cDcCaDE68F8E35B` | `qor1939mjhnh40ukw2aefeqxehx2me503c6m78j74k` |
| Shop | `0x41dB71E7efA4aD43B4328Df7d544106a9eC002EA` | `qor1g8dhrel05jk58dpj3hma23qsd20vqqh28jj6fy` |
| Payment provider | `0x2887C3644A6b433dBFD86Ab74d4e083b9fFB1ce3` | `qor19zruxez2ddpnm07cd2m56nsg8w0lk88ra8ttl6` |
| Shopping agent | `0x703275c6B27D08a9f10F84516C4cd9Ae786b84C8` | `qor1wqe8t34j05y2nug0s3gkcnxe4euxhpxgfcx8av` |

The two demo receipts, anchored on testnet: the 0.8 QOR order within a 1 QOR mandate (`0x2d5ac505107357ea4ba4e42265eeba5cedcc63b611409bc572f606dbc1034eb4`) and the 1.3 QOR order that exceeded it (`0xe62ed025580ac78cfbbc0dcff4eaf47a823322e6d96ee9a64530fb549d5fd2c1`). A receipt is about 14.9 KB; sealed to three parties about 20 KB; anchoring uses about 0.8 million gas.

### Deploy your own copy

```bash
pnpm --filter contracts window status
pnpm --filter contracts window register     # once: registers the deployer's signing key
pnpm --filter contracts window open         # an unscoped window, for the deploy
pnpm --filter contracts deploy:receipts     # answers Ignition's confirmation on stdin when unattended: echo y | …
pnpm --filter contracts check:precompiles   # a live eth_call to the two precompiles, never with a state override
pnpm --filter contracts export:abi
```

The contracts' `.env` (from `.env.example`) holds the deployer's `QORE_MNEMONIC` and `PRIVATE_KEY`; it is ignored by git.

## Tests and checks

```bash
pnpm --filter contracts test   # 52 tests on Hardhat's simulated network, with the two precompiles replaced by test doubles
pnpm --filter keys test
pnpm --filter shopper test
pnpm --filter web test
```

The contract tests cover the signature check itself (every guard of `Pqc.sol`: length, reserved prefix, key not registered, wrong algorithm, no proof of possession, bad signature, inactive or reverting precompile), shop registration (sender, key pinning, rotation, replay, deadlines), cards and their size caps, orders (ids that belong to the agent, unregistered shops), confirmations (fields, signer, pinned key, replay), anchors (parties, cards, sizes, paging) and the fail-closed behaviour when a precompile is inactive. The signed texts are held to the same vectors in TypeScript and Solidity (`apps/contracts/test/vectors/texts.json`). Each test that guards a rule was shown to fail when the rule was broken on purpose.

## Limits

- Testnet only. The PQC precompiles and the KEM registry are live on `qorechain-diana` only.
- One shop and one agent script in the MVP; the contract allows several shops.
- The receipt hides its content only. Who sent what to whom, its size and the number of parties are visible on chain.
- A shop that rotates its signing key after confirming leaves a warning, not a pass: the registry accepted the confirmation, but the signature can't be checked against the key now registered. A shopper that rotates its key makes old mandates fail the same check.
- Only the agent that placed a confirmed order, or its shop, can anchor a receipt for it, but anyone can place an order, so a party's list can be filled with receipts that fail the checks. They are listed in pages and each is checked on its own.
- The agent's payment must be a single native bank transfer; anything else is refused.
- QoreX has no button to register an encryption key, so the key tool is a command line.
- Receipts are not signed by the agent; the evidence is the mandate and confirmation signatures, the payment and the anchor.

## Thanks

### Sources and libraries

- [`@qorechain/qoreseal`](https://www.npmjs.com/package/@qorechain/qoreseal) 0.1.0 (sealing, opening and recipient cards), [`@qorechain/qoresign`](https://www.npmjs.com/package/@qorechain/qoresign) 0.2.0 and [`@qorechain/sdk`](https://www.npmjs.com/package/@qorechain/sdk) 0.14.0, all Apache-2.0; the QoreChain SDK also provides the accounts, signers, window messages and key registration the key tool and the agent use.
- OpenZeppelin Contracts 5.6.1 (`Strings`, MIT) for the signed texts.
- QoreSeal and the Build Before Q-Day Workshop 3 QoreSeal demo (Apache-2.0), whose key-registration, recipient-card and sealing patterns the key tool and the agent follow.
- `create-qorechain-dapp` 0.14.0 and its `hardhat` and `viem-wagmi` templates; Hardhat 3, viem, wagmi, RainbowKit, React, React Router, Vite and Vitest.
- The post-quantum agent-mandate work noted in the Ethereum Magicians thread above.

### Design

- **Type:** [Space Grotesk](https://github.com/floriankarsten/space-grotesk) and [IBM Plex Mono](https://github.com/IBM/plex), both under the SIL Open Font License 1.1, self-hosted through the Fontsource packages `@fontsource-variable/space-grotesk` 5.3.0 and `@fontsource/ibm-plex-mono` 5.3.0.
- **Icons:** [Lucide](https://lucide.dev) (`lucide-react` 1.86.0, ISC; icons derived from Feather are MIT).
- **Styles:** [Tailwind CSS](https://tailwindcss.com) 4.3.5 through its official Vite plugin `@tailwindcss/vite` (MIT).
- **Accessibility:** every text colour pair meets WCAG 2.2 AA (4.5:1, or 3:1 for large text), and control borders and focus rings meet 3:1. Each status (passed, checking, warning, failed) keeps one colour and always comes with an icon and a word.

## Licence

MIT, see [LICENSE](LICENSE). The AI assistant's part in building this is in [AI_USAGE.md](AI_USAGE.md).
