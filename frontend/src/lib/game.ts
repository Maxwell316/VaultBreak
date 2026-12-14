export enum Phase {
  None,
  Open,
  Setup,
  AwaitingReveal,
  Completed,
  Cancelled,
  Expired,
}

export enum Outcome {
  None,
  ThiefWins,
  DefenderWins,
}

export enum Loot {
  None,
  Common,
  Rare,
  Legendary,
}

export const LOOT_INFO: Record<Loot, { name: string; odds: string; cls: string }> = {
  [Loot.None]: { name: "No loot", odds: "", cls: "text-mist" },
  [Loot.Common]: { name: "Common", odds: "10/16", cls: "text-snow" },
  [Loot.Rare]: { name: "Rare", odds: "5/16", cls: "text-thief" },
  [Loot.Legendary]: { name: "Legendary", odds: "1/16", cls: "text-gold" },
};

export const ROUTES = [
  { id: 0, name: "Ventilation shaft", blurb: "Quiet and narrow. Easy to overlook, easy to corner." },
  { id: 1, name: "Main entrance", blurb: "Direct and bold. Everyone expects it." },
  { id: 2, name: "Underground tunnel", blurb: "Slow and dark. Nobody watches the floor." },
] as const;

export type Heist = {
  thief: `0x${string}`;
  defender: `0x${string}`;
  phase: Phase;
  outcome: Outcome;
  thiefSubmitted: boolean;
  defenderSubmitted: boolean;
  forfeit: boolean;
  loot: Loot;
  createdAt: bigint;
  submitDeadline: bigint;
};

export const ZERO = "0x0000000000000000000000000000000000000000";

export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export type Role = "thief" | "defender" | "spectator";

export function roleOf(h: Heist, me?: string): Role {
  if (!me) return "spectator";
  const m = me.toLowerCase();
  if (h.thief.toLowerCase() === m) return "thief";
  if (h.defender.toLowerCase() === m) return "defender";
  return "spectator";
}

/** Turns wallet / RPC errors into something a player can act on. */
export function friendlyError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/user rejected|user denied|rejected the request/i.test(msg)) return "Request cancelled in your wallet.";
  if (/DeadlinePassed/.test(msg)) return "The submission window has closed.";
  if (/AlreadySubmitted/.test(msg)) return "You have already locked in a choice.";
  if (/WrongPhase/.test(msg)) return "The match is not in the right phase for that. Refresh and try again.";
  if (/CannotJoinOwnHeist/.test(msg)) return "You can't defend your own heist. Ask someone else to join.";
  if (/insufficient funds/i.test(msg)) return "Not enough Sepolia ETH to pay for gas.";
  return msg.split("\n")[0].slice(0, 220);
}
