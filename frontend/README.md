# Vaultbreak web

Next.js + wagmi/viem + Zama Relayer SDK frontend for the Vaultbreak contract on Sepolia.

    npm install
    npm run dev        # http://localhost:3000
    npm run build && npm start

Defaults point at the deployed Sepolia contract and a public RPC; override via `.env.local`
(see `.env.example`). Webpack is used instead of Turbopack (`--webpack`) because the Zama SDK's wasm
bundle is known to build reliably that way.

`src/lib/abi.ts` is generated from the Hardhat artifact — regenerate after contract changes:

    node -e 'const a=require("../artifacts/contracts/Vaultbreak.sol/Vaultbreak.json").abi;require("fs").writeFileSync("src/lib/abi.ts","export const vaultbreakAbi = "+JSON.stringify(a,null,2)+" as const;\n")'

## End-to-end test (real Sepolia, real FHE)

`e2e/e2e.mjs` drives two headless-Chrome players through the UI with injected EIP-6963 wallets
(keys `PRIVATE_KEY` and `SEPOLIA_PLAYER_TWO_PRIVATE_KEY` from the repo-root `.env`, which never enter the page).
It plays one escape and one detected match. Needs `npm i -D puppeteer-core viem dotenv`, a running
`npm run build && npm start -- -p 3100`, and Google Chrome.

    node e2e/e2e.mjs        # or: node e2e/e2e.mjs a | b
