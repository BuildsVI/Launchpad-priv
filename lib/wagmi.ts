"use client";
import { createConfig, http } from "wagmi";
import { coinbaseWallet, injected, walletConnect } from "wagmi/connectors";
import { CHAINS } from "./chains";

const wcId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
const chains = CHAINS.map((c) => c.viem) as unknown as readonly [import("viem").Chain, ...import("viem").Chain[]];

// MetaMask, Rabby and Phantom announce themselves (EIP-6963) and show up as injected wallets.
export const wagmiConfig = createConfig({
  chains,
  ssr: true,
  multiInjectedProviderDiscovery: true,
  connectors: [
    injected(),
    coinbaseWallet({ appName: "Launchpad" }),
    ...(wcId ? [walletConnect({ projectId: wcId, showQrModal: true })] : []),
  ],
  transports: Object.fromEntries(CHAINS.map((c) => [c.id, http(c.rpc)])),
});
