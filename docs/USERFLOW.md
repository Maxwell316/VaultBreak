# How to play Vaultbreak

Vaultbreak is a two-player heist. One player is the **Thief**, the other is the **Defender**. Each secretly picks one of
three routes. The contract compares the two choices while they are still encrypted and tells you only who won.

## What you need

- A browser wallet (MetaMask, Rabby, Coinbase Wallet, or any wallet that works in the browser).
- The wallet switched to **Ethereum Sepolia** (a test network, no real money).
- A little Sepolia ETH for gas. Get some from any Sepolia faucet. A few cents' worth is enough for a whole match.
- A second person (or a second wallet in another browser profile) to play against.

## The rules in one minute

| Thing         | Rule                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------- |
| Routes        | Ventilation shaft, Main entrance, Underground tunnel.                                    |
| Thief         | Picks the route to break in through. Created the heist.                                  |
| Defender      | Picks the route to guard. Joined the heist.                                              |
| Same route    | The Defender guards the right door. The Thief is **caught**. The Defender wins.          |
| Different     | The Thief **gets away**. The Thief wins and also draws loot.                             |
| Loot          | Common (10/16), Rare (5/16) or Legendary (1/16). Random, and unrelated to the routes.    |
| Time limit    | After the Defender joins, each player has **1 hour** to lock in.                         |
| Forfeit       | If only one player locks in, the other forfeits and the locked-in player wins (no loot). |
| Nobody locks  | If neither player locks in before the deadline, the heist expires with no winner.        |
| Final choices | A locked choice cannot be changed.                                                       |

Your roles are fixed by the contract: whoever **creates** the heist is the Thief, whoever **joins** is the Defender.

## Playing as the Thief (you create the heist)

1. **Connect your wallet.** Click **Connect wallet** (top right). Make sure it shows Sepolia. If not, the page says
   "Switch your wallet to Ethereum Sepolia to play".
2. **Create the heist.** On the home page, click **Create a heist** and confirm in your wallet. You land on a page for
   your new heist, e.g. `/heist/5`.
3. **Invite your opponent.** The page says **Waiting for a Defender**. Click **Copy invite link** and send it to them.
   (Changed your mind before anyone joins? Click **Cancel heist**.)
4. **Wait for the Defender to join.** The page updates by itself. When they join, both seat cards show Seated and the
   one-hour clock starts.
5. **Choose your route.** Under **Choose your entry route**, pick one of the three. Think about what the Defender
   expects.
6. **Lock it in.** Click **Lock in choice**, then **Yes, lock in …** and confirm in your wallet. Your route is encrypted
   in your browser first, so it never appears anywhere in plain text. This is final.
7. **Wait for the Defender** if they haven't locked in yet. You can leave and come back to the same link.
8. **Reveal the result.** Once both choices are in, the page says **Both choices are locked**. Click **Reveal the
   result** and confirm. The decryption can take up to a minute.
9. **See the outcome.** You'll see **The vault is open** (you got away, with a loot badge) or **Thief detected**.

## Playing as the Defender (you join a heist)

1. **Open the invite link** your opponent sent you, or type their heist number into **Heist #** on the home page and
   click **Join heist**.
2. **Connect your wallet** on Sepolia.
3. **Take the seat.** Click **Join as Defender** and confirm. You can't join your own heist.
4. **Choose which route to defend.** Pick one of the three.
5. **Lock it in.** Click **Lock in choice**, then **Yes, lock in …**, and confirm. This is final.
6. **Reveal the result.** When both choices are locked, any connected wallet can click **Reveal the result**, and
   whoever clicks it pays the gas. You'll see **Thief detected** (you win) or **The vault is open** (the Thief got
   away).

## Checking your own choice

After you lock in, click **Show my choice** and sign the request in your wallet. Only you can decrypt your own route.
Your opponent cannot, and neither can anyone else, now or after the game ends.

## What everyone can see, and what no one can

| Public                                      | Sealed, even after the game          |
| ------------------------------------------- | ------------------------------------ |
| Who created and who joined                  | The Thief's route                    |
| That each player has locked in (never what) | The Defender's route                 |
| The result: caught or got away              | Only you can decrypt your own choice |
| The loot tier, when the Thief escapes       |                                      |

## When things go wrong

| Situation                            | What to do                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| The page says "Switch your wallet…"  | Change the network in your wallet to Ethereum Sepolia.                                                        |
| A button is greyed out               | Connect your wallet, check the network, and make sure it's your turn for that action.                         |
| Your opponent disappeared            | After the one-hour deadline, click **Settle timed-out heist**. They forfeit if you locked in and they didn't. |
| Neither of you locked in             | The heist expires with no winner. Start a new one.                                                            |
| You created a heist nobody joined    | Click **Cancel heist** while it's still waiting for a Defender.                                               |
| "Show my choice" or "Reveal" is slow | The decryption network can take up to a minute. Keep the tab open.                                            |
| You lost the heist number            | Open **History** (top right), filter by **Mine**, and click your heist.                                       |

## Finding old matches

Click **History** in the header. Filter by All, Mine, Open or Completed. Open any completed heist to see the outcome and
a link to the settlement transaction on Etherscan. Spectators see the result but never any route.
