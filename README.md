# Vaultbreak

**Plan in secret. Outsmart. Steal. Onchain.**

A two-player heist game where both players make a _hidden_ move and a smart contract decides the winner **without ever
decrypting either move**. Built on [Zama FHEVM](https://docs.zama.ai/protocol), live on Ethereum Sepolia.

- One player is the **Thief** and secretly picks an entry route (ventilation shaft / main entrance / underground
  tunnel).
- The other is the **Defender** and secretly guards one route.
- The contract compares the two _encrypted_ routes. Same route: the Thief is caught. Different route: the vault is open
  and the Thief draws a random loot tier (Common 10/16, Rare 5/16, Legendary 1/16).
- Only the final result (and the loot draw) is ever decrypted. **The routes stay sealed forever.**

|           |                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Network   | Ethereum Sepolia (11155111)                                                                                                     |
| Contract  | [`0xCf66Cf8926C44f33e204A1A2f4fA58D24c522916`](https://sepolia.etherscan.io/address/0xCf66Cf8926C44f33e204A1A2f4fA58D24c522916) |
| Live site | see [Deployment](#deployment)                                                                                                   |
| Docs      | [Demo script](docs/DEMO.md) · [Submission write-up](docs/SUBMISSION.md) · [PRD](PRD.md)                                         |

## How it works

```
 Thief browser ──encrypt(route)──┐                      ┌──encrypt(route)── Defender browser
                                 ▼                      ▼
                       submitRoute(handle, proof)  submitDefense(handle, proof)
                                 └────────┐    ┌────────┘
                                          ▼    ▼
                                  ┌──────────────────┐
                                  │  Vaultbreak.sol  │  FHE: detected = defenderValid &&
                                  │  (FHEVM, Sepolia)│        (!thiefValid || thief == defender)
                                  └────────┬─────────┘        + randEuint8(16) loot draw
                                           │ makePubliclyDecryptable(detected, loot)
                                           ▼
                      anyone ── Zama relayer/KMS publicDecrypt ──► finalize(cleartext, KMS proof)
                                                                   (contract verifies signatures)
```

1. **Create / join.** `createHeist()` seats the caller as Thief; `joinHeist(id)` seats the first joiner as Defender.
2. **Lock in.** Each player encrypts a route client-side (`euint8`) and submits it with an input proof. One submission
   per player, no replacement. Each ciphertext is ACL'd to the contract and its own submitter only.
3. **Resolve.** The second submission triggers the comparison in the same transaction, so nobody can resolve early or
   alone.
4. **Reveal.** The `detected` bit and the loot draw are made publicly decryptable. Anyone can fetch the KMS decryption
   and call `finalize`; `FHE.checkSignatures` rejects forged cleartexts or proofs from other matches.
5. **Timeouts.** After the submit window (1 hour from the Defender joining) anyone can call `claimTimeout`: if only one
   player locked in, the absent one forfeits; if neither did, the match expires with no winner.

### What is public vs. sealed

| Public                                      | Sealed (even after the game)                    |
| ------------------------------------------- | ----------------------------------------------- |
| Who created / joined                        | The Thief's route                               |
| _That_ each player locked in (never what)   | The Defender's guarded route                    |
| The result (caught / escaped) and loot tier | Only each player can decrypt their _own_ choice |

### Rules for edge cases

- **Out-of-range ciphertexts.** A contract can't reject an encrypted value without leaking its validity, so invalid
  inputs are penalised instead: an invalid Defender setup loses to the Thief; an invalid Thief route is always detected;
  if both are invalid the Defender's fault takes precedence.
- **Loot.** Drawn with `FHE.randEuint8(16)` (power-of-two bound, so no modulo bias) and independent of both routes, so
  revealing it leaks nothing about the choices. Loot is only awarded when the Thief escapes by the comparison, not by
  forfeit.
- **No expiry after both lock in.** Once both choices are in, the outcome is fixed; the reveal can happen at any time.

## Repository layout

```
contracts/Vaultbreak.sol   the whole game: lifecycle, encrypted choices, FHE resolution, reveal, timeouts
test/Vaultbreak.ts         46 mock-FHEVM tests (lifecycle, all 9 route pairs, invalid inputs, auth, forged proofs, timeouts, ACL)
test/VaultbreakSepolia.ts  one full match against the REAL Zama relayer + KMS on Sepolia
deploy/deploy.ts           hardhat-deploy script
frontend/                  Next.js + wagmi/viem + Zama Relayer SDK web app
frontend/e2e/e2e.mjs       two-player browser end-to-end test against Sepolia
docs/                      demo script and submission write-up
```

## Run it

Prerequisites: Node 20+.

```bash
# contracts
npm install
npm test                 # local FHEVM mock
npm run lint             # solhint (0 warnings) + eslint + prettier

# Sepolia (put PRIVATE_KEY and SEPOLIA_RPC_URL in .env, see hardhat.config.ts)
npm run deploy:sepolia
npm run test:sepolia     # full match on real infrastructure (≈2 min)

# web app
cd frontend && npm install && npm run dev      # http://localhost:3000
```

The web app defaults to the deployed Sepolia contract and a public RPC; override with `frontend/.env.local` (see
`frontend/.env.example`). Needs a browser wallet on Sepolia.

## Matches played on Sepolia

Settlement transactions on the current contract (each one verifies the KMS decryption proof onchain):

| Heist | How it was played                                     | Result                      | Settlement tx                                                                                                         |
| ----- | ----------------------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| #2    | `npm run test:sepolia` (scripted, real relayer + KMS) | Thief escapes, Rare loot    | [`0xe19df8…94bd`](https://sepolia.etherscan.io/tx/0xe19df8064342017fc9b514b4173c4e0a40167a8c830d0a0bdda6319cc1fc94bd) |
| #3    | Two browser profiles through the web UI               | Thief escapes, Common loot  | [`0xbd6915…9be2`](https://sepolia.etherscan.io/tx/0xbd69156001a17ebf8dafbef4157387cacdeed0400b8815f609b3e7ecce789be2) |
| #4    | Two browser profiles through the web UI               | Thief detected (same route) | [`0xa99f16…7dec`](https://sepolia.etherscan.io/tx/0xa99f16e4f88e71dd3333965784b5dffdade57316179e796fe74060f164b27dec) |

Heist #1 was an abandoned test run and was cancelled by its creator.

## Verification status

What is verified, and how:

- **Contract logic:** 46 tests on the Zama local mock, including all nine route pairings, invalid inputs, authorization,
  forged/replayed decryption proofs, timeouts and the confidentiality ACLs (opponent can't decrypt, routes never
  publicly decryptable).
- **Real infrastructure:** `npm run test:sepolia` plays a full match against the real Sepolia relayer and KMS.
- **Through the UI:** `frontend/e2e/e2e.mjs` plays an escape and a detected match with two separate browser
  profiles/wallets against the live contract, and asserts no route leaks into the opponent's page.

Known limits, stated plainly:

- The e2e test injects a scripted EIP-1193 wallet rather than driving a real wallet extension.
- The loot odds are enforced by constants and a power-of-two draw; the mock can't prove the real KMS-side randomness
  distribution, so that is reasoned about, not statistically tested on Sepolia.
- Anyone can take the open Defender seat (first come, first served); there's no invite-only matchmaking.
- Trust model: FHE confidentiality and result integrity rely on Zama's KMS threshold, as for any FHEVM app.
- Testnet only. No real funds. Not audited.

## Deployment

The web app is a standard Next.js app in `frontend/` (built with `next build --webpack`; the Zama SDK's wasm bundles
reliably that way). Deploy `frontend/` to any Next.js host, e.g. `cd frontend && vercel deploy --prod`.

## License

BSD-3-Clause-Clear, from the Zama Hardhat template this project was started from.
