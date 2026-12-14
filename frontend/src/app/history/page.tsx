"use client";

import { HeistList } from "@/components/HeistList";
import { EXPLORER, VAULTBREAK_ADDRESS } from "@/lib/config";

export default function HistoryPage() {
  return (
    <div className="pt-4">
      <h1 className="text-3xl font-bold">Heist history</h1>
      <p className="mt-2 max-w-2xl text-sm text-mist">
        Every heist ever played on the contract. Only lifecycle information and final results are public. The routes
        chosen by each player are never stored in the clear and are never revealed.{" "}
        <a
          className="text-gold underline"
          href={`${EXPLORER}/address/${VAULTBREAK_ADDRESS}`}
          target="_blank"
          rel="noreferrer"
        >
          View the contract on Etherscan ↗
        </a>
      </p>
      <div className="mt-8">
        <HeistList full />
      </div>
    </div>
  );
}
