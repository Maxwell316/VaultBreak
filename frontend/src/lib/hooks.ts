"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { sepolia } from "wagmi/chains";
import { vaultbreakAbi } from "./abi";
import { VAULTBREAK_ADDRESS } from "./config";
import { friendlyError, type Heist } from "./game";

export const contract = { address: VAULTBREAK_ADDRESS, abi: vaultbreakAbi } as const;

/** Live match state, re-read from the contract every few seconds. The UI never invents progression. */
export function useHeist(matchId: bigint | undefined) {
  const q = useReadContract({
    ...contract,
    chainId: sepolia.id,
    functionName: "getHeist",
    args: matchId !== undefined ? [matchId] : undefined,
    query: { enabled: matchId !== undefined, refetchInterval: 4000 },
  });
  return { ...q, heist: q.data as Heist | undefined };
}

/** Ticks once a second so countdowns stay live. */
export function useNow() {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export type TxState = { busy: boolean; step?: string; error?: string; hash?: `0x${string}` };

/** Wraps "send tx -> wait for receipt" with a step label and a human-readable error. */
export function useTx() {
  const { address } = useAccount();
  const publicClient = usePublicClient({ chainId: sepolia.id });
  const { writeContractAsync } = useWriteContract();
  const [state, setState] = useState<TxState>({ busy: false });

  const run = useCallback(
    async <T,>(
      step: string,
      fn: (write: typeof writeContractAsync) => Promise<`0x${string}`>,
      after?: (receipt: Awaited<ReturnType<NonNullable<typeof publicClient>["waitForTransactionReceipt"]>>) => T,
    ): Promise<T | undefined> => {
      if (!publicClient) return;
      setState({ busy: true, step });
      try {
        const hash = await fn(writeContractAsync);
        setState({ busy: true, step: "Waiting for confirmation…", hash });
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== "success") throw new Error("Transaction reverted onchain.");
        setState({ busy: false, hash });
        return after?.(receipt);
      } catch (e) {
        setState({ busy: false, error: friendlyError(e) });
        return undefined;
      }
    },
    [publicClient, writeContractAsync],
  );

  const fail = useCallback((error: string) => setState({ busy: false, error }), []);
  const progress = useCallback((step: string) => setState({ busy: true, step }), []);
  const reset = useCallback(() => setState({ busy: false }), []);

  return { state, run, fail, progress, reset, address, publicClient };
}
