"use client";

import Link from "next/link";
import { ConnectButton } from "./ConnectButton";

export function Header() {
  return (
    <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
      <Link href="/" className="group flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-lg border border-gold/40 bg-gold/10">
          <svg viewBox="0 0 24 24" className="h-5 w-5 text-gold" fill="none" stroke="currentColor" strokeWidth="1.8">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <circle cx="12" cy="12" r="3.5" />
            <path d="M12 8.5V5M12 19v-3.5M8.5 12H5M19 12h-3.5" strokeLinecap="round" />
          </svg>
        </span>
        <span className="text-lg font-semibold tracking-[0.18em]">VAULTBREAK</span>
      </Link>
      <div className="flex items-center gap-5">
        <Link href="/history" className="hidden text-sm text-mist transition hover:text-snow sm:inline">
          History
        </Link>
        <ConnectButton />
      </div>
    </header>
  );
}
