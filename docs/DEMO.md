# Vaultbreak: demo video script (about 3 minutes)

One take, two windows, one live match on Sepolia. Spoken lines are in quotes. **Do** lines are what your hands are
doing.

## Before you record

Do all of this first so nothing slows the take.

- [ ] **Two wallets, both on Sepolia, both funded.** 0.01 ETH each is plenty. Use two separate Chrome profiles so each
      has its own wallet extension. Name them "Thief" and "Defender".
- [ ] **Windows side by side.** Thief on the left, Defender on the right, both at `https://<your-site>` or
      `http://localhost:3001`. Zoom the browser to 110% so text is readable on video.
- [ ] **Warm up once.** Play one throwaway heist beforehand. The first encryption in a fresh tab loads the FHE public
      key and takes a few seconds, and the first KMS decryption can be slow. A warm tab makes the real take smooth.
- [ ] **A third tab on Etherscan** showing the contract: `0xCf66Cf8926C44f33e204A1A2f4fA58D24c522916` (Sepolia).
- [ ] **Backup footage.** Heist #3 (Thief escapes, Common loot) and heist #4 (Thief caught) already exist. If the live
      take stalls, cut to their `/heist/3` and `/heist/4` pages.
- [ ] Close other tabs, silence notifications, hide bookmarks.

Plan the match so both outcomes are covered in the story. For the live take, make the **Thief escape** (pick different
routes, for example Thief: tunnel, Defender: ventilation) because that also shows the loot reveal.

---

## 0:00 – 0:25 · The hook (landing page, either window)

**Do:** Start on the hero. After the first line, scroll slowly past "Three steps", the roles, and stop on **What the
chain sees**.

> "Vaultbreak is a two-player heist on a public blockchain, where both players' moves stay secret. One player is the
> Thief and picks a route into the vault. The other is the Defender and guards one route. If the Thief could see the
> defence, or the Defender could see the route, there is no game.
>
> Normally a public chain can't hide anything. Here, the contract compares the two moves while they are still encrypted,
> using Zama's fully homomorphic encryption. Only the result ever comes out."

## 0:25 – 0:45 · Create the heist (Thief window)

**Do:** Connect the wallet. Click **Create a heist**. Confirm in the wallet. The page jumps to `/heist/<id>` and shows
**Waiting for a Defender**.

> "I'm the Thief. Creating a heist seats me as the Thief. The contract fixes the roles, so nobody can swap sides later."

## 0:45 – 1:00 · The Defender joins

**Do:** Click **Copy invite link**. Paste it in the Defender window. Connect, then click **Join as Defender** and
confirm. Both seat cards now say Seated.

> "My opponent joins from the link. From this moment, each of us has one hour to lock in a move, and that deadline lives
> in the contract."

## 1:00 – 1:30 · The Defender locks a hidden move

**Do:** In the Defender window, pick a route on **Choose which route to defend**. Click **Lock in choice**, then **Yes,
lock in …**, then confirm in the wallet. The seat card changes to a locked state.

> "The Defender picks one of three routes: ventilation, main entrance or tunnel. Before anything leaves the browser, the
> choice is encrypted with the network's public key. Then it's sent with a proof that it's well formed. Notice the
> confirmation step: once locked, it's final."

## 1:30 – 1:50 · What the chain actually sees

**Do:** Switch to the Etherscan tab. Open that transaction. Show the input data and the `ChoiceLocked` event.

> "This is the whole transaction. A ciphertext handle and a proof. There is no route anywhere: not in the input, not in
> the logs. And the event only says that a player locked in, not what they chose."

## 1:50 – 2:10 · The Thief locks in

**Do:** Thief window: pick a route, **Lock in choice**, **Yes, lock in …**, confirm. The page changes to **Both choices
are locked**.

> "The Thief can't see any of that, so they just pick. The moment the second choice lands, the contract compares the two
> encrypted routes, in that same transaction. Nobody can resolve early, alone, or after seeing a move."

## 2:10 – 2:30 · Only you can read your own move

**Do:** In the Thief window click **Show my choice**, sign the request in the wallet, and let the route appear. Switch
to the Defender window and show it has no way to read the Thief's route.

> "I can decrypt my own route, with a signature. Nobody else can: not my opponent, not the chain, not us. That
> permission is set by the contract."

## 2:30 – 2:50 · Reveal the result

**Do:** Click **Reveal the result** in either window and confirm. While it says Revealing, keep talking. The KMS can
take up to a minute. Cut this wait in editing if you like.

> "Now one bit comes out: caught, or got away. The Zama network decrypts only that, and the contract verifies the
> network's signatures before it accepts it. So nobody, not even me, can fake the result."

## 2:50 – 3:10 · The outcome

**Do:** Show **The vault is open** or **Thief detected** in both windows. Point at the **Loot drawn** badge, then click
**View settlement on Etherscan**.

> "The Thief got away, so the contract also drew loot with encrypted randomness: Common, Rare or Legendary. That draw is
> independent of the routes, so a lucky escape never gives away which route the Thief took. And both routes stay sealed
> forever."

## 3:10 – 3:25 · Close

**Do:** Open **History**. Pause on the list. Finish on the landing page.

> "Every match is on-chain and verifiable: who played, who won, what they won. And what each player chose, nobody will
> ever know. Vaultbreak: plan in secret, outsmart, steal."

---

## If something goes slow

| Problem                                       | What to say / do                                                                                                  |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| First lock-in sits on "encrypting" for 5–10 s | "That's the browser loading the network's public key." Normal on a cold tab.                                      |
| Reveal or Show my choice takes 30–60 s        | Talk through the privacy model, or cut the wait in editing. The UI shows the decrypt stage.                       |
| Wallet popup is hidden behind the window      | Pin the wallet popup before recording, or click the extension icon.                                               |
| Transaction is stuck                          | Wait for one more block. If it doesn't land, switch to the backup footage of heist #3 or #4.                      |
| Wrong network                                 | The page says "Switch your wallet to Ethereum Sepolia to play". Fix this before recording.                        |
| Someone runs out of time                      | After an hour, anyone can click **Settle timed-out heist**: the absent player forfeits. Worth a one-line mention. |

## Lines worth landing

- "The contract computed an equality over two values it cannot read."
- "A commit-reveal game still reveals everything at the end and needs both players to come back. Here nothing is
  revealed except the outcome."
- "Abandon a match and you forfeit. That rule is in the contract, not in the UI."

## Optional 30-second cut

Landing hero, create, join, both lock in, reveal, outcome. Skip Etherscan and **Show my choice**, and use the line: "Two
players, two secret moves, one onchain verdict, and neither move is ever revealed."
