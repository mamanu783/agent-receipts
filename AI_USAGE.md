# How AI was used

Agent Receipts was built with an AI coding assistant (Claude Code) working under the author's direction. The product itself uses no AI: the shopping agent is a plain script and nothing is sent to a model at runtime.

## What the assistant did

- **Scaffolding:** ran QoreChain's official `create-qorechain-dapp` templates and kept their output unchanged in the first commit, then set up the pnpm workspace and the two command-line packages.
- **Code:** wrote the code in this repository:
  - the `ReceiptRegistry` contract, its Ignition module and the scripts that check the precompiles and export the ABI;
  - the key tool (register, publish, status);
  - the shopping agent (mandate check, payment, order, confirmation check, bundle, sealing, anchoring);
  - the web app's pages, the checks in the dispute centre, the refusal messages and the error pages.
- **Tests:** wrote the contract, key tool, agent and web tests. It also broke each rule on purpose to confirm that a test fails without it, and kept the failing logs.
- **Fact-checking:** checked every fact the code relies on against source code, saved documentation or a recorded run, and kept a ledger of what was confirmed and how. This covers QoreChain's REST and EVM endpoints, the precompiles, QoreSeal, QoreSign, the QoreChain SDK, Hardhat 3 and pnpm.
- **Testnet runs:** deployed the contract and ran the end-to-end flow on testnet with script accounts that play the shopper, the shop, the payment provider and the agent, and recorded the transaction hashes, gas, sizes and times.
- **Security:** designed against the hole classes found in earlier reviews of similar apps (fixed-window scans, records matched by an id alone, checks that fail open, signed texts that don't name their signer, replay, missing size limits, attacker-chosen fetch addresses, secrets in logs) and wrote tests for each.
- **Docs:** drafted this file, the README and the pull-request descriptions.

## How the interface was made

The owner chose a reference design as a mood board for the look: its type, palette, outlines, shadows and component feel. An AI coding session (Claude Code) then built the interface from the project's own UI research (the landing page, the key visuals, the screens, the flows and the wording) in that style. Nothing was copied from the reference: no layout, text, images or code. The session computed every colour pair's contrast with a script, checked each page at desktop and phone width, and kept every refusal message and its tests unchanged.

## What people did

- Chose the problem, the product and its scope, and approved the architecture, the contract design and the post-quantum design before any code was written.
- Set the rules the assistant followed: no assumption without a source or a run, testnet only, no secrets printed or committed, and every change through a pull request.
- Own the GitHub repository and the steps that need a person: signing with QoreX, the Vercel deployment, the fest page, the cover image and the demo video.
