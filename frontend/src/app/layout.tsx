import type { Metadata } from "next";
import { Barlow_Condensed, IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";
import { Header } from "@/components/Header";

const grotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-grotesk" });
const display = Barlow_Condensed({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-display" });
const plex = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex" });

export const metadata: Metadata = {
  title: "Vaultbreak — Plan in secret. Outsmart. Steal. Onchain.",
  description:
    "A two-player heist where the Thief and the Defender make hidden moves, resolved onchain with Zama's fully homomorphic encryption.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${grotesk.variable} ${plex.variable} ${display.variable}`}>
      <body className="antialiased">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-6xl px-5 pb-24">{children}</main>
          <footer className="mx-auto max-w-6xl px-5 pb-10 text-xs text-mist">
            Testnet demo on Ethereum Sepolia · no real funds · powered by Zama FHEVM
          </footer>
        </Providers>
      </body>
    </html>
  );
}
