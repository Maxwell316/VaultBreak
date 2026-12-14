# Vaultbreak — submission write-up

## One-line pitch

Vaultbreak is a two-player onchain heist where the Thief and Defender make secret moves; Zama-powered smart contracts
evaluate the encrypted choices without exposing either strategy, making hidden-information gameplay possible on a public
blockchain.

## The problem

Strategy games need hidden information. On a public chain, every move is readable the moment it's sent. The usual
workarounds are commit–reveal (everything is revealed at the end, and a losing player can simply refuse to reveal) or a
trusted game server (you have to trust the operator to store and resolve moves honestly).

## What we built

- **`Vaultbreak.sol`**: the entire game on FHEVM. Players submit encrypted routes (`euint8`); the contract evaluates
  `detected = defenderValid && (!thiefValid || thief == defender)` over ciphertexts, draws an encrypted random loot
  tier, and makes only those two values publicly decryptable. The KMS decrypts them and the contract verifies the
  signatures in `finalize`. Neither route is ever decrypted.
- **A web app** (Next.js, wagmi/viem, Zama Relayer SDK): encrypts in the browser, shows each player only their own
  choice (via an EIP-712 user-decrypt), walks both players through lock-in → reveal → result, and shows history.
- **Tests at three levels**: 46 local-mock tests, a full match on real Sepolia infrastructure, and a two-player browser
  end-to-end run through the UI.

## Why FHE is essential, not decorative

The comparison "did the Thief pick the route the Defender guards?" is the entire game, and it is evaluated on values the
contract itself cannot read. Remove the encryption and the Defender can just read the Thief's transaction. Commit–reveal
would reveal both moves and lets a loser stall. Here, the loser can't stall either: timeouts are enforced by the
contract, and the winner is determined the moment both ciphertexts are in.

## Design decisions worth calling out

1. **Invalid ciphertexts are penalised, not rejected.** Reverting on an out-of-range encrypted route would reveal that
   it was out of range. So the contract folds validity into the encrypted result: an invalid Defender setup loses, an
   invalid Thief route is always detected.
2. **Resolution happens in the same transaction as the second submission**, so no one can resolve early, alone, or
   selectively. The only thing left asynchronous is the KMS decryption, and it's permissionless.
3. **Randomness is decoupled from the choices.** The loot tier is a `randEuint8(16)` draw (power of two: no modulo
   bias), independent of both routes, so revealing it leaks nothing. We deliberately did _not_ make rewards depend on
   the route: that would reveal the Thief's route on every successful heist.
4. **Timeouts only apply before both choices are in.** After that the outcome is fixed, so nobody can profit from
   stalling the reveal.
5. **ACLs are minimal.** Each route is readable by the contract and its owner only; nothing about a route is ever
   publicly decryptable.

## Honest limitations

- The core mechanic is a 1-in-3 guess; strategic depth beyond that (route attributes, equipment) is future work. The
  loot draw adds excitement but not strategy.
- The first account to call `joinHeist` takes the Defender seat; there's no invite-only mode.
- The browser e2e test uses an injected scripted wallet, not a real wallet extension.
- Testnet only; not audited.

## Links

- Contract: https://sepolia.etherscan.io/address/0xCf66Cf8926C44f33e204A1A2f4fA58D24c522916
- Repository layout and run instructions: [README](../README.md)
- Demo script: [DEMO.md](DEMO.md)
