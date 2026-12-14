"use client";

import { useEffect, useRef, useState } from "react";
import { useAccount, useChainId, useConnect, useConnectors, useDisconnect, useSwitchChain } from "wagmi";
import { sepolia } from "wagmi/chains";
import { short } from "@/lib/game";

export function ConnectButton() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const connectors = useConnectors();
  const { connect, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: switching } = useSwitchChain();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (!mounted) return <div className="h-10 w-36 rounded-lg bg-ink-800/60" />;

  if (isConnected && address) {
    const wrong = chainId !== sepolia.id;
    return (
      <div className="flex items-center gap-2">
        {wrong && (
          <button
            onClick={() => switchChain({ chainId: sepolia.id })}
            disabled={switching}
            className="rounded-lg border border-danger/50 bg-danger/10 px-3 py-2 text-sm font-medium text-danger transition hover:bg-danger/20"
          >
            {switching ? "Switching…" : "Switch to Sepolia"}
          </button>
        )}
        <button
          onClick={() => disconnect()}
          title="Disconnect"
          className="group rounded-lg border border-line bg-ink-800 px-3 py-2 font-mono text-sm text-snow transition hover:border-mist/50"
        >
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-ok" />
          {short(address)}
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        disabled={isPending}
        className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-ink-950 transition hover:brightness-110 disabled:opacity-60"
      >
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl border border-line bg-ink-900 p-2 shadow-2xl">
          {connectors.length === 0 ? (
            <p className="p-3 text-sm text-mist">
              No wallet found. Install a browser wallet such as MetaMask, then reload.
            </p>
          ) : (
            connectors.map((c) => (
              <button
                key={c.uid}
                onClick={() => {
                  connect({ connector: c, chainId: sepolia.id });
                  setOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition hover:bg-ink-700"
              >
                {c.icon ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.icon} alt="" className="h-6 w-6 rounded" />
                ) : (
                  <span className="h-6 w-6 rounded bg-ink-700" />
                )}
                {c.name}
              </button>
            ))
          )}
          {error && <p className="px-3 pb-2 pt-1 text-xs text-danger">{error.message.split("\n")[0]}</p>}
        </div>
      )}
    </div>
  );
}
