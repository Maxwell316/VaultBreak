"use client";

import { Outcome, Phase } from "@/lib/game";
import { EXPLORER } from "@/lib/config";
import type { TxState } from "@/lib/hooks";

export function Panel({
  children,
  className = "",
  tone = "default",
}: {
  children: React.ReactNode;
  className?: string;
  tone?: "default" | "thief" | "gold" | "danger" | "ok";
}) {
  const tones = {
    default: "border-line",
    thief: "border-thief/40",
    gold: "border-gold/40",
    danger: "border-danger/40",
    ok: "border-ok/40",
  } as const;
  return (
    <section className={`rounded-2xl border bg-ink-900/80 p-6 backdrop-blur ${tones[tone]} ${className}`}>
      {children}
    </section>
  );
}

export function Button({
  children,
  variant = "gold",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "gold" | "thief" | "ghost" | "danger" }) {
  const v = {
    gold: "bg-gold text-ink-950 hover:brightness-110",
    thief: "bg-thief text-ink-950 hover:brightness-110",
    danger: "bg-danger text-ink-950 hover:brightness-110",
    ghost: "border border-line bg-ink-800 text-snow hover:border-mist/50",
  }[variant];
  return (
    <button
      {...props}
      className={`rounded-xl px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}
    >
      {children}
    </button>
  );
}

const PHASE_LABEL: Record<Phase, { text: string; cls: string }> = {
  [Phase.None]: { text: "Unknown", cls: "border-line text-mist" },
  [Phase.Open]: { text: "Waiting for Defender", cls: "border-gold/50 text-gold" },
  [Phase.Setup]: { text: "Choices in progress", cls: "border-thief/50 text-thief" },
  [Phase.AwaitingReveal]: { text: "Awaiting reveal", cls: "border-gold/50 text-gold" },
  [Phase.Completed]: { text: "Completed", cls: "border-ok/50 text-ok" },
  [Phase.Cancelled]: { text: "Cancelled", cls: "border-line text-mist" },
  [Phase.Expired]: { text: "Expired", cls: "border-line text-mist" },
};

export function PhasePill({ phase }: { phase: Phase }) {
  const p = PHASE_LABEL[phase] ?? PHASE_LABEL[Phase.None];
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${p.cls}`}>
      {p.text}
    </span>
  );
}

export function OutcomeText({ o }: { o: Outcome }) {
  return <>{o === Outcome.ThiefWins ? "Thief wins" : o === Outcome.DefenderWins ? "Defender wins" : "No winner"}</>;
}

export function TxStatus({ state, onDismiss }: { state: TxState; onDismiss?: () => void }) {
  if (!state.busy && !state.error) return null;
  return (
    <div
      role="status"
      className={`mt-4 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        state.error ? "border-danger/50 bg-danger/10 text-danger" : "border-line bg-ink-800 text-mist"
      }`}
    >
      <span className="flex items-center gap-2">
        {state.busy && <Spinner />}
        {state.error ?? state.step}
        {state.busy && state.hash && (
          <a className="underline" href={`${EXPLORER}/tx/${state.hash}`} target="_blank" rel="noreferrer">
            view tx
          </a>
        )}
      </span>
      {state.error && onDismiss && (
        <button onClick={onDismiss} className="text-xs underline">
          dismiss
        </button>
      )}
    </div>
  );
}

export function Spinner() {
  return (
    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-mist/40 border-t-gold" aria-hidden />
  );
}

export function fmtCountdown(secs: number) {
  const s = Math.max(0, secs);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}
