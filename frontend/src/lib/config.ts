import { createConfig, http } from "wagmi";
import { sepolia } from "wagmi/chains";

export const VAULTBREAK_ADDRESS = (process.env.NEXT_PUBLIC_VAULTBREAK_ADDRESS ??
  "0xCf66Cf8926C44f33e204A1A2f4fA58D24c522916") as `0x${string}`;

export const DEPLOY_BLOCK = BigInt(process.env.NEXT_PUBLIC_DEPLOY_BLOCK ?? "12315382");

export const RPC_URL = process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com";

export const wagmiConfig = createConfig({
  chains: [sepolia],
  transports: { [sepolia.id]: http(RPC_URL) },
  ssr: true,
});

export const EXPLORER = "https://sepolia.etherscan.io";
