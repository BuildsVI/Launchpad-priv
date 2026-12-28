import { arbitrum, base, bsc, hardhat, mainnet, sepolia, type Chain } from "viem/chains";
import type { Hex } from "./types";

export type Dex = { key: string; name: string; router: Hex };
export type ChainDef = {
  key: string;
  id: number;
  name: string;
  short: string;
  native: string;
  viem: Chain;
  rpc: string;
  explorer: string;
  dexscreener?: string;
  testnet: boolean;
  dexes: Dex[];
};


// Uniswap V2 routers from developers.uniswap.org/docs/protocols/v2/deployments (checked 2026-12-28).
// PancakeSwap V2 router is the long-standing BNB Chain deployment. WETH/WBNB is read from router.WETH().
export const CHAINS: ChainDef[] = [
  {
    key: "eth", id: 1, name: "Ethereum", short: "Ethereum", native: "ETH", viem: mainnet, testnet: false,
    rpc: process.env.NEXT_PUBLIC_RPC_ETH || "https://ethereum-rpc.publicnode.com",
    explorer: "https://etherscan.io", dexscreener: "ethereum",
    dexes: [{ key: "univ2", name: "Uniswap V2", router: "0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D" }],
  },
  {
    key: "base", id: 8453, name: "Base", short: "Base", native: "ETH", viem: base, testnet: false,
    rpc: process.env.NEXT_PUBLIC_RPC_BASE || "https://base-rpc.publicnode.com",
    explorer: "https://basescan.org", dexscreener: "base",
    dexes: [{ key: "univ2", name: "Uniswap V2", router: "0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24" }],
  },
  {
    key: "bnb", id: 56, name: "BNB Chain", short: "BNB", native: "BNB", viem: bsc, testnet: false,
    rpc: process.env.NEXT_PUBLIC_RPC_BNB || "https://bsc-rpc.publicnode.com",
    explorer: "https://bscscan.com", dexscreener: "bsc",
    dexes: [
      { key: "cake2", name: "PancakeSwap V2", router: "0x10ED43C718714eb63d5aA57B78B54704E256024E" },
      { key: "univ2", name: "Uniswap V2", router: "0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24" },
    ],
  },
  {
    key: "arb", id: 42161, name: "Arbitrum", short: "Arbitrum", native: "ETH", viem: arbitrum, testnet: false,
    rpc: process.env.NEXT_PUBLIC_RPC_ARB || "https://arbitrum-one-rpc.publicnode.com",
    explorer: "https://arbiscan.io", dexscreener: "arbitrum",
    dexes: [{ key: "univ2", name: "Uniswap V2", router: "0x4752ba5DBc23f44D87826276BF6Fd6b1C372aD24" }],
  },
  {
    key: "sepolia", id: 11155111, name: "Sepolia (testnet)", short: "Sepolia", native: "ETH", viem: sepolia, testnet: true,
    rpc: process.env.NEXT_PUBLIC_RPC_SEPOLIA || "https://ethereum-sepolia-rpc.publicnode.com",
    explorer: "https://sepolia.etherscan.io",
    dexes: [{ key: "univ2", name: "Uniswap V2", router: "0xeE567Fe1712Faf6149d80dA1E6934E354124CfE3" }],
  },
];

// Optional local chain for development (a Hardhat/Anvil node with Uniswap V2 deployed).
const localRpc = process.env.NEXT_PUBLIC_RPC_LOCAL, localRouter = process.env.NEXT_PUBLIC_LOCAL_ROUTER;
if (localRpc && localRouter) {
  CHAINS.push({
    key: "local", id: 31337, name: "Local node", short: "Local", native: "ETH", viem: hardhat, testnet: true,
    rpc: localRpc, explorer: "http://localhost", dexes: [{ key: "univ2", name: "Uniswap V2", router: localRouter as Hex }],
  });
}

export const chainById = (id: number) => CHAINS.find((c) => c.id === id);
export const chainByKey = (k: string) => CHAINS.find((c) => c.key === k);
export const platformKey = (chainId: number, router: string) => `${chainId}:${router.toLowerCase()}`;
export const DEAD: Hex = "0x000000000000000000000000000000000000dEaD";
