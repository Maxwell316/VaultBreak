"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount, useChainId, useWalletClient } from "wagmi";
import { sepolia } from "wagmi/chains";
import { vaultbreakAbi } from "@/lib/abi";
import { DEPLOY_BLOCK, EXPLORER, VAULTBREAK_ADDRESS } from "@/lib/config";
import { decryptOwnRoute, encryptRoute, publicDecryptResult } from "@/lib/fhe";
import { LOOT_INFO, Loot, Outcome, Phase, ROUTES, friendlyError, roleOf, short, ZERO, type Heist, type Role } from "@/lib/game";
import { contract, useHeist, useNow, useTx } from "@/lib/hooks";
import { RoutePicker } from "./RoutePicker";
import { Button, OutcomeText, Panel, PhasePill, TxStatus, fmtCountdown } from "./ui";

const STEPS = ["Seats", "Hidden moves", "Reveal", "Result"] as const;

function stepIndex(p: Phase) {
  if (p === Phase.Open) return 0;
  if (p === Phase.Setup) return 1;
  if (p === Phase.AwaitingReveal) return 2;
  return 3;
}

export function HeistView({ matchId }: { matchId: bigint }) {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { data: wallet } = useWalletClient();
  const { heist, isLoading, error, refetch } = useHeist(matchId);
  const tx = useTx();
  const now = useNow();

  const [choice, setChoice] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [myRoute, setMyRoute] = useState<number | null>(null);
  const [completedTx, setCompletedTx] = useState<`0x${string}` | null>(null);
  const [copied, setCopied] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const role: Role = heist ? roleOf(heist, address) : "spectator";
  const onSepolia = chainId === sepolia.id;
  const canAct = mounted && isConnected && onSepolia;

  // Find the settlement tx for the explorer link (best effort; some RPCs limit log ranges).
  const completed = heist?.phase === Phase.Completed;
  useEffect(() => {
    if (!completed || !tx.publicClient || completedTx) return;
    tx.publicClient
      .getContractEvents({
        address: VAULTBREAK_ADDRESS,
        abi: vaultbreakAbi,
        eventName: "HeistCompleted",
        args: { matchId },
        fromBlock: DEPLOY_BLOCK,
      })
      .then((logs) => setCompletedTx(logs[0]?.transactionHash ?? null))
      .catch(() => {});
  }, [completed, tx.publicClient, matchId, completedTx]);

  if (isLoading) return <p className="mt-10 text-mist">Loading heist…</p>;
  if (error || !heist) {
    const missing = error && /MatchNotFound/.test(error.message);
    return (
      <Panel className="mt-8" tone="danger">
        <p className="font-semibold">{missing ? `Heist #${matchId} does not exist.` : "Could not load this heist."}</p>
        {!missing && <p className="mt-1 text-sm text-mist">{friendlyError(error)}</p>}
      </Panel>
    );
  }

  const h: Heist = heist;
  const deadline = Number(h.submitDeadline);
  const secsLeft = deadline - now;
  const pastDeadline = h.phase === Phase.Setup && secsLeft <= 0;
  const mySubmitted = role === "thief" ? h.thiefSubmitted : role === "defender" ? h.defenderSubmitted : false;

  // -------------------------------------------------------------- actions

  const join = () =>
    tx.run("Confirm in your wallet to take the Defender seat…", (w) =>
      w({ ...contract, functionName: "joinHeist", args: [matchId] }),
      () => void refetch(),
    );

  const cancel = () =>
    tx.run("Confirm to cancel this heist…", (w) => w({ ...contract, functionName: "cancelHeist", args: [matchId] }), () => void refetch());

  const lock = async () => {
    if (choice === null || !address || role === "spectator") return;
    tx.progress("Encrypting your choice in your browser… (first time can take a few seconds)");
    let enc;
    try {
      enc = await encryptRoute(choice, address);
    } catch (e) {
      tx.fail(friendlyError(e));
      return;
    }
    await tx.run(
      "Confirm in your wallet to lock your encrypted choice…",
      (w) =>
        w({
          ...contract,
          functionName: role === "thief" ? "submitRoute" : "submitDefense",
          args: [matchId, enc.handle, enc.proof],
        }),
      () => {
        setChoice(null);
        setConfirming(false);
        void refetch();
      },
    );
  };

  const reveal = async () => {
    if (!tx.publicClient) return;
    try {
      tx.progress("Asking the Zama KMS to decrypt the result… (can take up to a minute)");
      const [detected, loot] = (await Promise.all([
        tx.publicClient.readContract({ ...contract, functionName: "getResultHandle", args: [matchId] }),
        tx.publicClient.readContract({ ...contract, functionName: "getLootHandle", args: [matchId] }),
      ])) as [`0x${string}`, `0x${string}`];
      const { cleartexts, proof } = await publicDecryptResult(detected, loot);
      await tx.run(
        "Confirm in your wallet to settle the result onchain…",
        (w) => w({ ...contract, functionName: "finalize", args: [matchId, cleartexts, proof] }),
        () => void refetch(),
      );
    } catch (e) {
      tx.fail(friendlyError(e));
    }
  };

  const claimTimeout = () =>
    tx.run("Confirm to settle the timed-out match…", (w) => w({ ...contract, functionName: "claimTimeout", args: [matchId] }), () => void refetch());

  const revealMine = async () => {
    if (!tx.publicClient || !address || !wallet) return;
    try {
      tx.progress("Sign the request in your wallet to decrypt your own choice…");
      const handle = (await tx.publicClient.readContract({
        ...contract,
        functionName: "getMyChoiceHandle",
        args: [matchId],
        account: address,
      })) as `0x${string}`;
      setMyRoute(
        await decryptOwnRoute(handle, address, wallet, (stage) =>
          tx.progress(
            stage === "sign"
              ? "Sign the request in your wallet to decrypt your own choice…"
              : "Decrypting with the Zama KMS… (can take up to a minute)",
          ),
        ),
      );
      tx.reset();
    } catch (e) {
      tx.fail(friendlyError(e));
    }
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  // --------------------------------------------------------------- render

  const step = stepIndex(h.phase);
  const terminalOther = h.phase === Phase.Cancelled || h.phase === Phase.Expired;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">
          Heist <span className="font-mono text-gold">#{matchId.toString()}</span>
        </h1>
        <PhasePill phase={h.phase} />
        {role !== "spectator" && (
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${role === "thief" ? "bg-thief/15 text-thief" : "bg-gold/15 text-gold"}`}>
            you are the {role}
          </span>
        )}
      </div>

      {/* progress rail */}
      {!terminalOther && (
        <ol className="mt-6 grid grid-cols-4 gap-2" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s} className="min-w-0">
              <div className={`h-1 rounded-full ${i <= step ? "bg-gold" : "bg-line"}`} />
              <div className={`mt-2 truncate text-xs ${i === step ? "text-snow" : "text-mist"}`}>{s}</div>
            </li>
          ))}
        </ol>
      )}

      {/* seats */}
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Seat
          kind="thief"
          addr={h.thief}
          me={role === "thief"}
          locked={h.thiefSubmitted}
          showLock={h.phase !== Phase.Open}
        />
        <Seat
          kind="defender"
          addr={h.defender === ZERO ? undefined : h.defender}
          me={role === "defender"}
          locked={h.defenderSubmitted}
          showLock={h.phase !== Phase.Open}
        />
      </div>

      {/* main stage */}
      <div className="mt-6">
        {!mounted ? null : !isConnected ? (
          h.phase !== Phase.Completed && !terminalOther && (
            <Panel>
              <p className="text-mist">Connect your wallet (top right) to take part in this heist.</p>
            </Panel>
          )
        ) : !onSepolia ? (
          <Panel tone="danger">
            <p className="text-danger">Your wallet is on the wrong network. Switch to Ethereum Sepolia.</p>
          </Panel>
        ) : null}

        {/* OPEN */}
        {h.phase === Phase.Open && (
          <Panel tone="gold" className="mt-4">
            {role === "thief" ? (
              <>
                <h2 className="text-xl font-semibold">Waiting for a Defender</h2>
                <p className="mt-2 text-mist">Share this link with the player who will guard the vault.</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Button onClick={copyLink} variant="ghost">
                    {copied ? "Link copied ✓" : "Copy invite link"}
                  </Button>
                  <Button onClick={cancel} variant="ghost" disabled={!canAct || tx.state.busy}>
                    Cancel heist
                  </Button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-xl font-semibold">The Defender seat is open</h2>
                <p className="mt-2 text-mist">
                  Join to guard the vault. You will secretly pick which route to defend. You can&apos;t see the
                  Thief&apos;s plan, and they can&apos;t see yours.
                </p>
                <Button className="mt-4" onClick={join} disabled={!canAct || tx.state.busy}>
                  Join as Defender
                </Button>
              </>
            )}
          </Panel>
        )}

        {/* SETUP */}
        {h.phase === Phase.Setup && (
          <Panel tone={role === "thief" ? "thief" : "gold"} className="mt-4">
            {role === "spectator" ? (
              <>
                <h2 className="text-xl font-semibold">Both players are choosing in secret</h2>
                <p className="mt-2 text-mist">You are watching. Choices stay encrypted. Only the result will be revealed.</p>
              </>
            ) : mySubmitted ? (
              <>
                <h2 className="flex items-center gap-2 text-xl font-semibold">
                  <span className="text-ok">✓</span> Your choice is locked
                </h2>
                <p className="mt-2 text-mist">
                  It is stored encrypted onchain and can&apos;t be changed. Waiting for the{" "}
                  {role === "thief" ? "Defender" : "Thief"} to lock in.
                </p>
                <MyChoice role={role} route={myRoute} onReveal={revealMine} busy={tx.state.busy} />
              </>
            ) : (
              <>
                <h2 className="text-xl font-semibold">
                  {role === "thief" ? "Choose your entry route" : "Choose which route to defend"}
                </h2>
                <p className="mt-2 text-sm text-mist">
                  {role === "thief"
                    ? "If the Defender guards the same route, you are caught. Pick the one they won't expect."
                    : "If the Thief enters through the route you guard, they are caught. Predict their move."}{" "}
                  Your pick is encrypted before it leaves your browser.
                </p>
                <div className="mt-5">
                  <RoutePicker
                    value={choice}
                    onChange={(v) => {
                      setChoice(v);
                      setConfirming(false);
                    }}
                    accent={role === "thief" ? "thief" : "gold"}
                    disabled={!canAct || tx.state.busy}
                    label="Route"
                  />
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  {!confirming ? (
                    <Button
                      variant={role === "thief" ? "thief" : "gold"}
                      disabled={choice === null || !canAct || tx.state.busy || secsLeft <= 0}
                      onClick={() => setConfirming(true)}
                    >
                      Lock in choice
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant={role === "thief" ? "thief" : "gold"}
                        disabled={!canAct || tx.state.busy}
                        onClick={lock}
                      >
                        Yes, lock in {choice !== null ? ROUTES[choice].name.toLowerCase() : ""}
                      </Button>
                      <Button variant="ghost" disabled={tx.state.busy} onClick={() => setConfirming(false)}>
                        Back
                      </Button>
                      <span className="text-sm text-mist">This is final. You can&apos;t change it after locking.</span>
                    </>
                  )}
                </div>
              </>
            )}

            <Countdown secsLeft={secsLeft} />
            {pastDeadline && (
              <div className="mt-4 rounded-xl border border-danger/40 bg-danger/10 p-4">
                <p className="text-sm text-danger">
                  The submission window has closed.{" "}
                  {h.thiefSubmitted && !h.defenderSubmitted
                    ? "The Defender never locked in and forfeits. The Thief wins."
                    : h.defenderSubmitted && !h.thiefSubmitted
                      ? "The Thief never locked in and forfeits. The Defender wins."
                      : "Nobody locked in, so the heist expires with no winner."}
                </p>
                <Button className="mt-3" variant="danger" onClick={claimTimeout} disabled={!canAct || tx.state.busy}>
                  Settle timed-out heist
                </Button>
              </div>
            )}
          </Panel>
        )}

        {/* AWAITING REVEAL */}
        {h.phase === Phase.AwaitingReveal && (
          <Panel tone="gold" className="mt-4">
            <h2 className="text-xl font-semibold">Both choices are locked</h2>
            <p className="mt-2 text-mist">
              The contract has compared the two encrypted routes. Only one bit is revealed: caught or not. Anyone can
              trigger the reveal: the Zama KMS decrypts it, and the contract verifies the proof before accepting it.
            </p>
            <Button className="mt-4" onClick={reveal} disabled={!canAct || tx.state.busy}>
              {tx.state.busy ? "Revealing…" : "Reveal the result"}
            </Button>
            {role !== "spectator" && <MyChoice role={role} route={myRoute} onReveal={revealMine} busy={tx.state.busy} />}
          </Panel>
        )}

        {/* COMPLETED */}
        {h.phase === Phase.Completed && (
          <OutcomeBanner heist={h} role={role} txHash={completedTx} myRoute={myRoute} onRevealMine={revealMine} busy={tx.state.busy} />
        )}

        {/* CANCELLED / EXPIRED */}
        {terminalOther && (
          <Panel className="mt-4">
            <h2 className="text-xl font-semibold">
              {h.phase === Phase.Cancelled ? "This heist was cancelled" : "This heist expired"}
            </h2>
            <p className="mt-2 text-mist">
              {h.phase === Phase.Cancelled
                ? "The creator withdrew it before anyone joined."
                : "Neither player locked in before the deadline, so there is no winner."}
            </p>
            <Link href="/" className="mt-4 inline-block text-gold underline">
              Back to the lobby
            </Link>
          </Panel>
        )}

        <TxStatus state={tx.state} onDismiss={tx.reset} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- pieces

function Seat({
  kind,
  addr,
  me,
  locked,
  showLock,
}: {
  kind: "thief" | "defender";
  addr?: string;
  me: boolean;
  locked: boolean;
  showLock: boolean;
}) {
  const thief = kind === "thief";
  return (
    <div
      className={`relative overflow-hidden rounded-2xl border p-5 ${thief ? "border-thief/40" : "border-gold/40"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thief ? "/art/thief.jpg" : "/art/defender.jpg"}
        alt=""
        className="absolute inset-0 -z-20 h-full w-full object-cover opacity-40"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink-950 via-ink-950/80 to-ink-950/40" />
      <div className="flex items-center justify-between">
        <span className={`text-xs font-semibold uppercase tracking-[0.2em] ${thief ? "text-thief" : "text-gold"}`}>
          {thief ? "The Thief" : "The Defender"}
        </span>
        {me && <span className="rounded bg-snow/10 px-2 py-0.5 text-xs">you</span>}
      </div>
      <div className="mt-6 font-mono text-lg">{addr ? short(addr) : "Open seat"}</div>
      <div className="mt-2 text-sm">
        {!addr ? (
          <span className="text-mist">Waiting for a player</span>
        ) : !showLock ? (
          <span className="text-mist">Seated</span>
        ) : locked ? (
          <span className="text-ok">🔒 Choice locked (encrypted)</span>
        ) : (
          <span className="text-mist">Choosing…</span>
        )}
      </div>
    </div>
  );
}

function Countdown({ secsLeft }: { secsLeft: number }) {
  return (
    <p className="mt-5 text-xs text-mist">
      {secsLeft > 0 ? (
        <>
          Time left to lock in: <span className="font-mono text-snow">{fmtCountdown(secsLeft)}</span>. A player who
          doesn&apos;t lock in before the deadline forfeits.
        </>
      ) : (
        "Submission window closed."
      )}
    </p>
  );
}

function MyChoice({
  role,
  route,
  onReveal,
  busy,
}: {
  role: Role;
  route: number | null;
  onReveal: () => void;
  busy: boolean;
}) {
  if (role === "spectator") return null;
  return (
    <div className="mt-4 rounded-xl border border-line bg-ink-800 p-4 text-sm">
      {route === null ? (
        <>
          <span className="text-mist">Forgot what you picked? Only you can decrypt it.</span>{" "}
          <button className="text-gold underline disabled:opacity-50" onClick={onReveal} disabled={busy}>
            Show my choice
          </button>
        </>
      ) : (
        <span>
          Your {role === "thief" ? "route" : "guarded route"}: <b className="text-snow">{ROUTES[route]?.name ?? route}</b>{" "}
          <span className="text-mist">(visible only to you, on this screen)</span>
        </span>
      )}
    </div>
  );
}

function OutcomeBanner({
  heist,
  role,
  txHash,
  myRoute,
  onRevealMine,
  busy,
}: {
  heist: Heist;
  role: Role;
  txHash: `0x${string}` | null;
  myRoute: number | null;
  onRevealMine: () => void;
  busy: boolean;
}) {
  const thiefWon = heist.outcome === Outcome.ThiefWins;
  const iWon = role === "spectator" ? null : (role === "thief") === thiefWon;

  const title = thiefWon ? "The vault is open" : "Thief detected";
  const line =
    role === "spectator"
      ? thiefWon
        ? "The Thief slipped past the Defender and got away clean."
        : "The Defender guarded the right route and caught the Thief."
      : iWon
        ? thiefWon
          ? "You picked a route the Defender wasn't watching. The vault is yours."
          : "You read the Thief perfectly. They walked straight into your trap."
        : thiefWon
          ? "The Thief found a route you weren't guarding."
          : "You walked into the Defender's trap. The heist failed.";

  return (
    <section
      className={`relative isolate mt-4 overflow-hidden rounded-3xl border ${thiefWon ? "border-gold/50" : "border-danger/50"}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thiefWon ? "/art/vault.jpg" : "/art/hero.jpg"}
        alt=""
        className="absolute inset-0 -z-20 h-full w-full object-cover"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/30" />
      <div className="px-8 py-12 sm:px-12">
        <p className={`font-mono text-xs uppercase tracking-[0.3em] ${thiefWon ? "text-gold" : "text-danger"}`}>
          {heist.forfeit ? "Won by forfeit" : "Result revealed"} · <OutcomeText o={heist.outcome} />
        </p>
        <h2 className="mt-3 text-4xl font-bold sm:text-5xl">
          {iWon === null ? title : iWon ? "You win." : "You lose."}
        </h2>
        {iWon !== null && (
          <p className={`mt-1 text-2xl font-semibold ${thiefWon ? "text-gold" : "text-danger"}`}>{title}</p>
        )}
        <p className="mt-4 max-w-xl text-snow/85">{line}</p>
        {thiefWon && heist.loot !== Loot.None && (
          <p className="mt-4 inline-flex items-center gap-3 rounded-xl border border-gold/40 bg-gold/10 px-4 py-2 text-sm">
            <span className="text-mist">Loot drawn:</span>
            <b className={`text-lg ${LOOT_INFO[heist.loot].cls}`}>{LOOT_INFO[heist.loot].name}</b>
            <span className="text-xs text-mist">odds {LOOT_INFO[heist.loot].odds} · random, independent of both routes</span>
          </p>
        )}
        {heist.forfeit && (
          <p className="mt-2 max-w-xl text-sm text-mist">
            The losing player did not lock in before the deadline, so no comparison was needed.
          </p>
        )}
        <p className="mt-4 max-w-xl text-sm text-mist">
          Both routes stay sealed. Only the result was ever decrypted.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link href="/" className="rounded-xl bg-gold px-5 py-3 text-sm font-semibold text-ink-950 transition hover:brightness-110">
            Start another heist
          </Link>
          {txHash && (
            <a
              href={`${EXPLORER}/tx/${txHash}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-line bg-ink-900/70 px-5 py-3 text-sm transition hover:border-mist/50"
            >
              View settlement on Etherscan ↗
            </a>
          )}
        </div>
        {role !== "spectator" && !heist.forfeit && (
          <div className="mt-6 max-w-md">
            <MyChoice role={role} route={myRoute} onReveal={onRevealMine} busy={busy} />
          </div>
        )}
      </div>
    </section>
  );
}

