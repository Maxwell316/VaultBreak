"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { parseEventLogs } from "viem";
import { useAccount, useChainId } from "wagmi";
import { sepolia } from "wagmi/chains";
import { vaultbreakAbi } from "@/lib/abi";
import { useTx } from "@/lib/hooks";
import { VAULTBREAK_ADDRESS } from "@/lib/config";
import { HeistList } from "@/components/HeistList";
import { Button, Panel, TxStatus } from "@/components/ui";
import { RouteIcon } from "@/components/RouteIcon";
import { LOOT_INFO, Loot, ROUTES } from "@/lib/game";

export default function Home() {
  const router = useRouter();
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { state, run, reset } = useTx();
  const [joinId, setJoinId] = useState("");
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const ready = mounted && isConnected && chainId === sepolia.id;

  const create = () =>
    run(
      "Confirm in your wallet to create the heist…",
      (write) => write({ address: VAULTBREAK_ADDRESS, abi: vaultbreakAbi, functionName: "createHeist" }),
      (receipt) => {
        const [log] = parseEventLogs({ abi: vaultbreakAbi, logs: receipt.logs, eventName: "HeistCreated" });
        if (log) router.push(`/heist/${log.args.matchId}`);
      },
    );

  const go = () => {
    const n = joinId.trim().replace("#", "");
    if (/^\d+$/.test(n) && n !== "0") router.push(`/heist/${n}`);
  };

  return (
    <>
      {/* HERO */}
      <section className="relative isolate left-1/2 flex min-h-[calc(100svh-84px)] w-screen -translate-x-1/2 items-center justify-center overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/hero.jpg" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-center" />
        {/* vignette: dark edges + darker centre behind the copy, image still visible everywhere */}
        <div className="absolute inset-0 -z-10 bg-ink-950/10" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(5,10,24,0.35)_0%,rgba(5,10,24,0)_55%,rgba(5,10,24,0.45)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-t from-ink-950 to-transparent" />
        <div className="mx-auto max-w-5xl px-6 py-20 text-center sm:py-28">
          <p className="mb-5 font-mono text-xs font-medium uppercase tracking-[0.35em] text-gold sm:text-sm">
            Encrypted · Onchain · Two players
          </p>
          <h1 className="font-display text-[clamp(3rem,8.5vw,7rem)] font-bold uppercase leading-[0.95] tracking-tight drop-shadow-[0_2px_16px_rgba(0,0,0,0.5)]">
            Plan in secret.
            <br />
            <span className="text-thief">Outsmart.</span> <span className="text-gold">Steal.</span>
          </h1>
          <p className="mx-auto mt-7 max-w-2xl text-lg font-medium leading-snug text-snow sm:text-xl">
            One player breaks into the vault. The other guards it. Both lock in a hidden move, and the contract decides
            who wins without either move ever being revealed.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button onClick={create} disabled={!ready || state.busy}>
              {state.busy ? "Creating…" : "Create a heist"}
            </Button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                go();
              }}
              className="flex items-center gap-2"
            >
              <input
                value={joinId}
                onChange={(e) => setJoinId(e.target.value)}
                inputMode="numeric"
                placeholder="Heist #"
                aria-label="Heist number"
                className="w-28 rounded-xl border border-line bg-ink-900/80 px-4 py-3 font-mono text-sm outline-none focus:border-gold"
              />
              <Button type="submit" variant="ghost" disabled={!/^#?\d+$/.test(joinId.trim())}>
                Join heist
              </Button>
            </form>
          </div>
          {mounted && !isConnected && <p className="mt-4 text-sm text-mist">Connect a wallet on Sepolia to create a heist.</p>}
          {mounted && isConnected && chainId !== sepolia.id && (
            <p className="mt-4 text-sm text-danger">Switch your wallet to Ethereum Sepolia to play.</p>
          )}
          <TxStatus state={state} onDismiss={reset} />
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            {[
              ["3", "routes"],
              ["2", "players"],
              ["3", "loot tiers"],
              ["0", "moves revealed"],
            ].map(([n, l]) => (
              <div key={l} className="rounded-lg border border-line bg-ink-950/60 px-4 py-2 backdrop-blur">
                <span className="font-display text-2xl font-extrabold text-gold">{n}</span>{" "}
                <span className="font-mono text-[11px] uppercase tracking-widest text-mist">{l}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <SectionHead kicker="How it works" title="Three steps. One verdict." />
      <section className="mt-8 grid gap-4 md:grid-cols-3">
        {[
          ["01", "Create & join", "The creator is the Thief. Whoever joins the open seat is the Defender. Roles are fixed by the contract."],
          ["02", "Lock in a hidden move", "Pick one of three routes. Your choice is encrypted in your browser before it ever touches the chain."],
          ["03", "The contract decides", "It compares both encrypted choices. Same route: the Thief is caught. Different route: the vault is open."],
        ].map(([n, t, d]) => (
          <Panel key={n}>
            <div className="font-display text-5xl font-extrabold text-gold/80">{n}</div>
            <h3 className="mt-2 text-lg font-bold">{t}</h3>
            <p className="mt-2 text-sm text-mist">{d}</p>
          </Panel>
        ))}
      </section>

      {/* ROLES */}
      <SectionHead kicker="Pick your side" title="Thief or Defender" />
      <section className="mt-8 grid gap-4 md:grid-cols-2">
        {[
          {
            img: "/art/thief.jpg",
            role: "The Thief",
            tone: "text-thief",
            border: "border-thief/40",
            lines: [
              "You create the heist and pick the route you will break in through.",
              "Escape if the Defender guards a different route.",
              "Escaping also draws loot: Common, Rare or Legendary.",
            ],
          },
          {
            img: "/art/defender.jpg",
            role: "The Defender",
            tone: "text-gold",
            border: "border-gold/40",
            lines: [
              "You join an open heist and secretly guard one route.",
              "Win by guarding the same route the Thief picked.",
              "Neither of you can see the other's move. Ever.",
            ],
          },
        ].map((r) => (
          <article key={r.role} className={`group relative overflow-hidden rounded-2xl border ${r.border} bg-ink-900`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={r.img}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-40 transition duration-500 group-hover:scale-105 group-hover:opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/70 to-ink-950/20" />
            <div className="relative flex min-h-[340px] flex-col justify-end p-7">
              <h3 className={`font-display text-4xl font-extrabold uppercase ${r.tone}`}>{r.role}</h3>
              <ul className="mt-3 space-y-2 text-sm font-medium text-snow/90">
                {r.lines.map((l) => (
                  <li key={l}>— {l}</li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </section>

      {/* ROUTES */}
      <SectionHead kicker="The vault" title="Three ways in" />
      <section className="mt-8 grid gap-4 md:grid-cols-3">
        {ROUTES.map((r) => (
          <Panel key={r.id}>
            <RouteIcon id={r.id} className="h-12 w-12 text-gold" />
            <h3 className="mt-4 text-lg font-bold">{r.name}</h3>
            <p className="mt-1 text-sm text-mist">{r.blurb}</p>
          </Panel>
        ))}
      </section>

      {/* LOOT */}
      <SectionHead kicker="The prize" title="Escape with loot" />
      <section className="mt-8 grid gap-4 md:grid-cols-3">
        {[Loot.Common, Loot.Rare, Loot.Legendary].map((l) => (
          <Panel key={l} tone={l === Loot.Legendary ? "gold" : l === Loot.Rare ? "thief" : "default"}>
            <div className={`font-display text-4xl font-extrabold uppercase ${LOOT_INFO[l].cls}`}>{LOOT_INFO[l].name}</div>
            <div className="mt-1 font-mono text-sm text-mist">{LOOT_INFO[l].odds} chance</div>
          </Panel>
        ))}
      </section>
      <p className="mt-3 text-sm text-mist">
        Loot comes from an encrypted random draw that is independent of the routes, so a lucky escape never gives away
        which route the Thief took.
      </p>

      {/* PUBLIC vs PRIVATE */}
      <SectionHead kicker="Privacy" title="What the chain sees" />
      <section className="mt-8 grid gap-4 md:grid-cols-2">
        <Panel tone="ok">
          <h3 className="font-semibold text-ok">Public</h3>
          <ul className="mt-3 space-y-1.5 text-sm text-mist">
            <li>Who created and who joined</li>
            <li>That each player has locked in (never what)</li>
            <li>The final result: caught or got away</li>
            <li>The loot tier, when the Thief escapes</li>
          </ul>
        </Panel>
        <Panel tone="danger">
          <h3 className="font-semibold text-danger">Sealed, even after the game</h3>
          <ul className="mt-3 space-y-1.5 text-sm text-mist">
            <li>The Thief&apos;s route</li>
            <li>The Defender&apos;s guarded route</li>
            <li>Only you can ever decrypt your own choice</li>
          </ul>
        </Panel>
      </section>

      {/* RULES / FAQ */}
      <SectionHead kicker="Fair play" title="Rules of the house" />
      <section className="mt-8 grid gap-4 md:grid-cols-2">
        {[
          ["Nobody can stall you", "Once the Defender joins, each player has one hour to lock in. If only one does, the absent player forfeits and anyone can claim the result."],
          ["Cheating gets penalised", "An out-of-range route is not rejected, because that would leak information. It simply loses: an invalid Defender loses, an invalid Thief is always caught."],
          ["No early peeking", "The comparison runs in the same transaction as the second lock-in. Nobody can resolve early, alone, or after seeing a move."],
          ["Testnet only", "Runs on Ethereum Sepolia with Zama FHEVM. No real funds are ever at stake."],
        ].map(([t, d]) => (
          <Panel key={t}>
            <h3 className="font-bold">{t}</h3>
            <p className="mt-2 text-sm text-mist">{d}</p>
          </Panel>
        ))}
      </section>

      {/* LIST */}
      <section className="mt-14">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="font-display text-4xl font-extrabold uppercase sm:text-5xl">Recent heists</h2>
          <Link href="/history" className="text-sm text-gold underline">
            View all history →
          </Link>
        </div>
        <HeistList />
      </section>

      {/* FINAL CTA */}
      <section className="mt-20 rounded-3xl border border-gold/30 bg-gradient-to-br from-ink-900 to-ink-800 px-6 py-14 text-center">
        <h2 className="font-display text-5xl font-extrabold uppercase sm:text-6xl">
          Ready to <span className="text-gold">break in?</span>
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-mist">Grab a wallet with Sepolia ETH, open a heist, and send the link to a friend.</p>
        <div className="mt-6 flex justify-center">
          <Button onClick={create} disabled={!ready || state.busy}>
            {state.busy ? "Creating…" : "Create a heist"}
          </Button>
        </div>
      </section>
    </>
  );
}

function SectionHead({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div className="mt-20">
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-gold">{kicker}</p>
      <h2 className="mt-2 font-display text-4xl font-extrabold uppercase sm:text-5xl">{title}</h2>
    </div>
  );
}
