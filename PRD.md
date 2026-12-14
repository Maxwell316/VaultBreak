# Vaultbreak — Product Requirements Document (PRD)

**Working title:** Vaultbreak  
**Tagline:** Plan in Secret. Outsmart. Steal. Onchain.  
**Product type:** Two-player asymmetric strategy / heist game  
**Target network:** Ethereum Sepolia  
**Core technology:** Zama FHEVM  
**Document status:** Product and technical proposal — implementation decisions must be validated against the current Zama SDK and contract APIs.

---

## 1. Executive summary

Vaultbreak is a two-player onchain strategy game built around hidden decisions. One player takes the role of the Thief and attempts to break into a vault. The other takes the role of the Defender and secretly configures the vault's defenses.

Both players submit encrypted choices. The smart contract evaluates the encounter using Zama's Fully Homomorphic Encryption (FHE) capabilities, allowing the game to determine whether the heist succeeds without revealing the players' secret choices prematurely.

Vaultbreak is designed to make confidential computation visible through gameplay. Players understand why secrecy matters: if the Thief sees the traps, the challenge disappears; if the Defender sees the route, the defense becomes trivial.

The MVP focuses on one vault, two players, a small set of routes and defenses, one resolution, and a clear result.

## 2. Problem and opportunity

### Problem

Many onchain games publish strategic decisions as ordinary contract state or transaction data. When a strategy must remain hidden until an opponent has committed, public visibility can undermine the game.

A centralized game server can hide moves, but players must trust the operator to store and resolve those moves honestly.

### Opportunity

FHE allows a smart contract to process encrypted inputs without first exposing their plaintext values. Vaultbreak uses that property to support simultaneous hidden decisions and contract-based resolution.

## 3. Product vision and goals

**Vision:** Create a competitive onchain game where strategy can remain private while outcomes are resolved transparently.

### Primary goals

1. Give both players meaningful decisions that should remain hidden.
2. Evaluate those decisions using encrypted computation.
3. Prevent either player from changing their choice after submission.
4. Produce a clear, deterministic resolution.
5. Use randomness only where it adds gameplay value and can be implemented fairly.
6. Deliver a short, replayable game loop suitable for a hackathon demo.

### Non-goals for the first release

- A large multiplayer world or persistent RPG.
- Complex maps, movement simulation, or dozens of unit types.
- Real-money wagering.
- Player-created arbitrary trap logic.
- A full economy, marketplace, or token system.
- Production-grade matchmaking at scale.

## 4. Target users and roles

### Thief

The Thief chooses how to enter the vault and attempts to avoid the Defender's hidden defenses. The Thief should be able to reason about risk and make a strategic choice without knowing the exact trap placement.

### Defender

The Defender configures the vault by assigning a limited defense resource to a route or selecting a defense pattern. The Defender should make a meaningful prediction about the Thief's likely behavior.

### Spectator

A spectator can observe the match's public progress and final outcome but cannot see hidden choices before the reveal stage.

## 5. Proposed MVP game design

### Game board

One vault with three entry routes:

1. **Ventilation shaft** — a quiet but constrained route.
2. **Main entrance** — direct and potentially high reward, but exposed.
3. **Underground tunnel** — an alternative route with its own risk/reward profile.

The exact route attributes are game-balance parameters and should be tuned through playtesting rather than treated as real-world security mechanics.

### Defender setup

The Defender receives a limited defense budget and secretly assigns one trap or guard to one route. For the simplest MVP, the Defender selects exactly one of the three routes.

### Thief decision

The Thief secretly selects one of the three routes.

### Resolution

Once both encrypted choices are submitted and locked:
- The contract compares the encrypted route selections.
- If the selected route matches the defended route, the Thief is detected and the heist fails.
- If the route does not match, the heist succeeds.
- The contract computes the result while the choices remain encrypted.
- The result is revealed according to the game's access and reveal policy.

This simple matching mechanic is easy to explain, but it is not enough by itself for a deep strategy game. The MVP should add a small number of meaningful route/defense attributes or a limited resource choice if time allows.

### Optional reward randomness

A successful heist may receive a randomized loot tier. Random loot should be a secondary mechanic, not a substitute for strategic depth. The reward distribution must be documented and implemented without introducing avoidable bias.

## 6. Core gameplay loop

1. A player creates a heist and becomes the Thief.
2. A second player joins and becomes the Defender.
3. The Defender selects a hidden defense.
4. The Thief selects a hidden route.
5. Both choices are submitted as encrypted inputs.
6. The contract locks both submissions.
7. FHE evaluates the encounter.
8. The game reveals success or failure.
9. The game optionally generates and reveals a reward tier.
10. The match is recorded and players can start another round.

## 7. Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Connect wallet on Ethereum Sepolia | Must |
| FR-02 | Create a heist and assign the creator the Thief role | Must |
| FR-03 | Allow a second player to join as Defender | Must |
| FR-04 | Present the three route choices | Must |
| FR-05 | Allow Defender to submit a hidden defense | Must |
| FR-06 | Allow Thief to submit a hidden route | Must |
| FR-07 | Store choices as encrypted values | Must |
| FR-08 | Enforce one submission per player per match | Must |
| FR-09 | Lock choices before resolution | Must |
| FR-10 | Evaluate the encounter using encrypted computation | Must |
| FR-11 | Reveal the outcome through the supported decryption flow | Must |
| FR-12 | Handle player timeouts and abandoned matches | Should |
| FR-13 | Generate a randomized reward after success | Should |
| FR-14 | Show match history and explorer links | Should |
| FR-15 | Add multiple vaults, equipment, and advanced abilities | Later |

## 8. Confidentiality and fairness requirements

### Confidentiality

- Thief route and Defender setup must be encrypted before being stored or processed.
- Neither player should be able to inspect the opponent's plaintext choice before resolution.
- Access control must be explicit and tested.
- Public events should expose only match lifecycle information, not secret choices.
- The frontend must not leak private selections through logs, analytics, URLs, or shared browser state.
- The game should reveal only the final information required by its rules.

### Fairness

- Each role must be assigned exactly once.
- A player can submit only for their own role.
- Each player can submit only once per match.
- Resolution must not happen until both valid choices are submitted, unless a documented timeout rule applies.
- Once submitted, choices cannot be replaced.
- The result must be computed by the contract, not by a frontend assertion.
- Any reward randomness must be generated and bounded fairly.
- Timeout, cancellation, and tie behavior must be deterministic.

## 9. Technical approach

### Proposed stack

- **Smart contracts:** Solidity
- **Confidential computation:** Zama FHEVM
- **Development and tests:** Hardhat with compatible Zama tooling
- **Frontend:** Next.js and TypeScript
- **Wallet integration:** Wagmi and Viem
- **Styling:** Tailwind CSS
- **Network:** Ethereum Sepolia
- **FHE interaction:** Zama Relayer SDK and the currently supported client-side encryption/decryption workflow

Pin compatible package versions from the official Zama documentation. Validate APIs against the current release rather than relying on older examples.

### High-level architecture

1. **Frontend:** Presents the game board, role-specific choices, encrypted submission, and result states.
2. **Vaultbreak contract:** Owns match creation, role assignment, deadlines, encrypted choices, state transitions, and resolution.
3. **FHEVM:** Compares and processes the encrypted player choices.
4. **Relayer/client SDK:** Supports encryption, input submission, and the required decryption workflow.
5. **Ethereum Sepolia:** Stores the contract state and transaction history.

### Contract responsibilities

- Create a match and assign the Thief role.
- Allow exactly one Defender to join.
- Track match phases and deadlines.
- Accept encrypted choices from the correct players.
- Validate and store ciphertexts.
- Grant the required ACL permissions.
- Prevent duplicate or replacement submissions.
- Evaluate the choices using FHE.
- Trigger result reveal and reward calculation.
- Handle timeout and cancellation rules.
- Emit public events that do not leak private choices.

### Frontend responsibilities

- Wallet connection and Sepolia network validation.
- Create/join match flows.
- Role-specific game interface.
- Route and defense selection.
- Encryption and transaction submission.
- Clear confirmation that a choice is locked.
- Pending FHE resolution and decryption states.
- Outcome, reward, and match-history views.

## 10. State machine

Suggested match phases:

1. **Open:** Match created; waiting for Defender.
2. **Setup:** Both players assigned; waiting for hidden submissions.
3. **ReadyToResolve:** Both encrypted choices accepted and locked.
4. **Resolving:** FHE computation or asynchronous processing is underway.
5. **AwaitingReveal:** Result is ready for the supported reveal/decryption workflow.
6. **Completed:** Outcome is available and match is settled.
7. **Cancelled/Expired:** A documented timeout or cancellation condition occurred.

Every state transition must be enforced by the contract. The frontend should reflect contract state rather than inventing its own progression.

## 11. Encrypted game logic

For the simplest mechanic, represent each route using a small integer:
- 0 = ventilation shaft
- 1 = main entrance
- 2 = underground tunnel

The Defender submits an encrypted defended-route value. The Thief submits an encrypted chosen-route value.

The contract compares the encrypted values. A match indicates detection; a mismatch indicates a successful entry. The outcome remains encrypted until the reveal stage.

This is a small but meaningful FHE example: the contract evaluates whether two hidden choices match without requiring either choice to be exposed first.

The implementation must validate:
- Inputs are within the allowed route range.
- Only the correct player can submit each choice.
- Each choice is submitted once.
- Both choices are locked before comparison.
- The result cannot be altered after resolution.

## 12. Randomness and reward design

Randomness should add excitement without weakening the core strategic mechanic.

A successful heist may receive one of three loot tiers, for example:
- Common
- Rare
- Legendary

The probability distribution must be stated clearly in the game rules and encoded in the contract.

Zama encrypted randomness may be used where appropriate, but the implementation must respect the API's range constraints and avoid modulo bias. Do not claim that a reward is verifiable or unbiased without tests and a clear explanation of the random-generation method.

The MVP can ship without randomized loot if the randomness workflow threatens the delivery schedule. The confidential route/defense resolution is the essential feature.

## 13. UX and visual direction

**Visual identity:** A cinematic stealth-heist interface. Use dark navy and charcoal surfaces, electric blue for the Thief, warm gold for the vault and rewards, and restrained red for danger states.

### Main screens

- **Landing page:** Explains the premise and provides Create Heist / Join Heist actions.
- **Lobby:** Shows the match ID, player roles, and waiting status.
- **Game board:** Shows three routes and the vault; each role sees its own selection controls.
- **Submission state:** Shows that the encrypted choice was received and locked.
- **Resolution:** Shows that the contract is evaluating the encounter.
- **Outcome:** Reveals success/failure, reward tier if enabled, and transaction details.
- **History:** Lists completed matches and outcomes.

The interface must not reveal an opponent's hidden selection through animations, selected-state styling, network responses, or debug information.

## 14. Security and abuse considerations

- Role and player authorization on every state-changing function.
- Strict phase validation and replay protection.
- Duplicate submission prevention.
- No plaintext choices in events or logs.
- Correct ciphertext validation and ACL configuration.
- Deadline handling that cannot be exploited to force an unfair outcome.
- Protection against one player resolving before the other submits.
- Tests for invalid routes, invalid ciphertexts, unauthorized callers, and stale matches.
- No real funds or valuable rewards in the hackathon MVP.

## 15. Testing and acceptance criteria

The MVP is acceptable when:

- Two distinct Sepolia wallets can create and join a match.
- The roles are assigned correctly.
- Both players can submit encrypted choices.
- Neither player can access the opponent's choice before the reveal stage.
- A player cannot submit twice or change a locked choice.
- The contract evaluates matching and non-matching choices correctly.
- The result is revealed only after valid resolution.
- Unauthorized callers cannot change the match or settle it.
- Timeout behavior is deterministic and tested if included.
- The frontend handles pending and failed FHE/decryption operations.
- At least one full end-to-end match is demonstrated on Sepolia using real FHE infrastructure, not only local mock tests.

## 16. Delivery plan

1. **Architecture proof:** Build a minimal encrypted equality comparison and prove the intended ACL/decryption flow.
2. **Match lifecycle:** Implement create, join, role assignment, phases, deadlines, and authorization.
3. **Encrypted choices:** Implement route and defense submissions, validation, and one-time locking.
4. **Resolution:** Compare encrypted choices and implement the result-reveal flow.
5. **Frontend:** Build the lobby, board, submission, resolution, and outcome screens.
6. **Integration:** Run full matches on Sepolia with real FHE infrastructure.
7. **Submission polish:** Documentation, deployed site, transaction references, demo video, and project write-up.

## 17. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| The simple route mechanic feels shallow | High | Add meaningful route/defense trade-offs, not just cosmetic choices |
| Players infer choices from transaction or UI behavior | High | Encrypt inputs and audit all frontend/network surfaces |
| ACL or decryption flow is misconfigured | High | Prototype and test player access early |
| Player submits and then abandons | Medium | Define deadlines and timeout outcomes |
| Random reward adds complexity | Medium | Make loot randomness optional for MVP |
| Local mocks conceal Sepolia integration issues | High | Run real Sepolia tests early |

## 18. Success metrics

- A complete two-player heist can be played end to end.
- Both players make meaningful hidden decisions.
- Choices remain confidential until the intended reveal stage.
- The contract correctly resolves matching and non-matching choices.
- No player can replace a committed choice.
- The interface clearly communicates the game's private and public information.
- A new user can understand and complete a match without developer assistance.
- The demo clearly explains how FHE changes the gameplay.

## 19. Submission narrative

**Short pitch:**  
“Vaultbreak is a two-player onchain heist game where the Thief and Defender make secret moves. Zama-powered smart contracts evaluate their encrypted choices without exposing either strategy prematurely, making hidden-information gameplay possible on a public blockchain.”

**Core message:**  
Vaultbreak demonstrates how FHE can make strategic onchain games possible without forcing players to reveal their moves before the game resolves.

---

## Appendix: implementation principles

- Use current official Zama documentation as the source of truth for APIs and supported operations.
- Keep the first game loop small and correct.
- Treat the route/defense comparison as the core FHE demonstration.
- Do not expose plaintext choices in frontend state shared with the opponent or in public events.
- Make randomness optional until the encrypted decision loop works reliably.
- Never use mock-only test success as proof of real Sepolia functionality.
