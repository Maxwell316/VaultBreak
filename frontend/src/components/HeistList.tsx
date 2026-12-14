"use client";

import Link from "next/link";
import { useState } from "react";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { sepolia } from "wagmi/chains";
import { vaultbreakAbi } from "@/lib/abi";
import { VAULTBREAK_ADDRESS } from "@/lib/config";
import { LOOT_INFO, Loot, Outcome, Phase, roleOf, short, ZERO, type Heist } from "@/lib/game";
import { Button, OutcomeText, PhasePill } from "./ui";

const FILTERS = ["all", "mine", "open", "completed"] as const;
type Filter = (typeof FILTERS)[number];

/** `full` turns this into the paginated, filterable history view. */
export function HeistList({ full = false }: { full?: boolean }) {
  const pageSize = full ? 20 : 8;
  const [pages, setPages] = useState(1);
  const [filter, setFilter] = useState<Filter>("all");
  const { address } = useAccount();
  const count = useReadContract({
    address: VAULTBREAK_ADDRESS,
    abi: vaultbreakAbi,
    chainId: sepolia.id,
    functionName: "matchCount",
    query: { refetchInterval: 8000 },
  });
  const total = Number(count.data ?? 0n);
  const shown = Math.min(total, pageSize * pages);
  const ids = Array.from({ length: shown }, (_, i) => BigInt(total - i));

  const rows = useReadContracts({
    contracts: ids.map((id) => ({
      address: VAULTBREAK_ADDRESS,
      abi: vaultbreakAbi,
      chainId: sepolia.id,
      functionName: "getHeist" as const,
      args: [id] as const,
    })),
    query: { enabled: ids.length > 0, refetchInterval: 8000 },
  });

  if (count.isLoading) return <p className="text-sm text-mist">Loading heists…</p>;
  if (total === 0)
    return <p className="rounded-xl border border-dashed border-line p-6 text-sm text-mist">No heists yet. Be the first.</p>;

  const keep = (h: Heist | undefined) => {
    if (!h || filter === "all") return true;
    if (filter === "mine") return roleOf(h, address) !== "spectator";
    if (filter === "open") return h.phase === Phase.Open;
    return h.phase === Phase.Completed;
  };

  return (
    <div>
      {full && (
        <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter heists">
          {FILTERS.map((f) => (
            <button
              key={f}
              role="tab"
              aria-selected={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded-full border px-4 py-1.5 text-sm capitalize transition ${
                filter === f ? "border-gold bg-gold/10 text-gold" : "border-line text-mist hover:border-mist/50"
              }`}
            >
              {f === "mine" ? "My heists" : f}
            </button>
          ))}
        </div>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-ink-900/70">
        {ids.map((id, i) => {
          const h = rows.data?.[i]?.result as Heist | undefined;
          if (!keep(h)) return null;
          if (!h) {
            return (
              <li key={id.toString()} className="px-5 py-4 text-sm text-mist">
                #{id.toString()} …
              </li>
            );
          }
          const role = roleOf(h, address);
          const joinable = h.phase === Phase.Open && role === "spectator";
          return (
            <li key={id.toString()}>
              <Link
                href={`/heist/${id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 transition hover:bg-ink-800"
              >
                <span className="w-12 font-mono text-sm text-gold">#{id.toString()}</span>
                <PhasePill phase={h.phase} />
                <span className="font-mono text-xs text-mist">
                  <span className="text-thief">thief</span> {short(h.thief)}
                  {" · "}
                  <span className="text-gold">defender</span> {h.defender === ZERO ? "open seat" : short(h.defender)}
                </span>
                <span className="ml-auto flex items-center gap-3 text-sm">
                  {role !== "spectator" && (
                    <span className="rounded bg-ink-700 px-2 py-0.5 text-xs text-snow">you · {role}</span>
                  )}
                  {h.phase === Phase.Completed && h.loot !== Loot.None && (
                    <span className={`text-xs ${LOOT_INFO[h.loot].cls}`}>{LOOT_INFO[h.loot].name} loot</span>
                  )}
                  {h.phase === Phase.Completed && (
                    <span className={h.outcome === Outcome.ThiefWins ? "text-thief" : "text-gold"}>
                      <OutcomeText o={h.outcome} />
                      {h.forfeit && <span className="text-mist"> · forfeit</span>}
                    </span>
                  )}
                  {joinable && <span className="font-semibold text-gold">Join →</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {full && shown < total && (
        <div className="mt-4 text-center">
          <Button variant="ghost" onClick={() => setPages((p) => p + 1)}>
            Load older heists ({total - shown} more)
          </Button>
        </div>
      )}
      {full && (
        <p className="mt-3 text-xs text-mist">
          {total} heist{total === 1 ? "" : "s"} total · showing the latest {shown}
        </p>
      )}
    </div>
  );
}
