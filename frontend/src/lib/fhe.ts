"use client";

import type { FhevmInstance } from "@zama-fhe/relayer-sdk/web";
import { bytesToHex, type WalletClient } from "viem";
import { RPC_URL, VAULTBREAK_ADDRESS } from "./config";

/**
 * Lazily boots the Zama relayer SDK in the browser (wasm + public keys are heavy, so this runs
 * once and is shared). It must never run during SSR.
 */
let instancePromise: Promise<FhevmInstance> | null = null;

export function getFhe(): Promise<FhevmInstance> {
  if (typeof window === "undefined") throw new Error("FHE SDK is browser-only");
  if (!instancePromise) {
    instancePromise = (async () => {
      const sdk = await import("@zama-fhe/relayer-sdk/web");
      await sdk.initSDK();
      return sdk.createInstance({ ...sdk.SepoliaConfig, network: RPC_URL });
    })().catch((e) => {
      instancePromise = null; // allow retry after a transient failure
      throw e;
    });
  }
  return instancePromise;
}

/** Encrypts a route (0..2) for this contract and user. Returns viem-ready hex values. */
export async function encryptRoute(route: number, user: `0x${string}`) {
  const fhe = await getFhe();
  const input = fhe.createEncryptedInput(VAULTBREAK_ADDRESS, user);
  input.add8(route);
  const { handles, inputProof } = await input.encrypt();
  return { handle: bytesToHex(handles[0]), proof: bytesToHex(inputProof) };
}

/**
 * Asks the KMS for the cleartexts of the publicly-decryptable handles (the `detected` bit, then the
 * loot draw). Order must match what `finalize` expects.
 */
export async function publicDecryptResult(detectedHandle: `0x${string}`, lootHandle: `0x${string}`) {
  const fhe = await getFhe();
  const res = await fhe.publicDecrypt([detectedHandle, lootHandle]);
  return { cleartexts: res.abiEncodedClearValues, proof: res.decryptionProof };
}

/** Lets a player read back THEIR OWN locked route. Requires a wallet signature (EIP-712). */
export async function decryptOwnRoute(
  handle: `0x${string}`,
  user: `0x${string}`,
  wallet: WalletClient,
  onStage?: (stage: "sign" | "decrypt") => void,
) {
  const fhe = await getFhe();
  const keypair = fhe.generateKeypair();
  const start = Math.floor(Date.now() / 1000);
  const days = 1;
  const eip712 = fhe.createEIP712(keypair.publicKey, [VAULTBREAK_ADDRESS], start, days);
  onStage?.("sign");
  const signature = await wallet.signTypedData({
    account: user,
    domain: eip712.domain,
    types: { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
    primaryType: "UserDecryptRequestVerification",
    message: eip712.message,
  } as never);
  onStage?.("decrypt");
  const out = await fhe.userDecrypt(
    [{ handle, contractAddress: VAULTBREAK_ADDRESS }],
    keypair.privateKey,
    keypair.publicKey,
    signature.replace("0x", ""),
    [VAULTBREAK_ADDRESS],
    user,
    start,
    days,
  );
  return Number(out[handle as keyof typeof out]);
}
