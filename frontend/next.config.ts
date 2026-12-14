import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // The Zama relayer SDK ships wasm; keep it out of the server bundle entirely.
  serverExternalPackages: ["@zama-fhe/relayer-sdk"],
  webpack: (config) => {
    config.experiments = { ...config.experiments, asyncWebAssembly: true };
    config.resolve.fallback = { ...config.resolve.fallback, fs: false, net: false, tls: false };
    return config;
  },
  turbopack: { root: path.resolve(__dirname) },
  outputFileTracingRoot: path.resolve(__dirname),
};

export default nextConfig;
