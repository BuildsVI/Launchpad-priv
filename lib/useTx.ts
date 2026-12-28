"use client";
import { useAccount, useSwitchChain, useConfig } from "wagmi";
import { getPublicClient, getWalletClient } from "wagmi/actions";
import { chainById } from "./chains";
import { useToast } from "@/components/Toasts";
import { useConnections } from "@/components/Connections";

/** Signs a transaction on a given chain with toasts (sign → pending → confirmed) and returns the receipt. */
export function useTx() {
  const cfg = useConfig();
  const { isConnected, chainId: current } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { toast, update } = useToast();
  const { open } = useConnections();

  async function prepare(chainId: number) {
    if (!isConnected) { open("wl"); throw new Error("Connect your wallet first"); }
    if (current !== chainId) await switchChainAsync({ chainId });
    const wallet = await getWalletClient(cfg, { chainId });
    const pub = getPublicClient(cfg, { chainId })!;
    return { wallet, pub };
  }

  async function send(chainId: number, label: string, fn: (w: Awaited<ReturnType<typeof prepare>>["wallet"]) => Promise<`0x${string}`>) {
    const { wallet, pub } = await prepare(chainId);
    const id = toast("sign", "Confirm in your wallet", label);
    try {
      const hash = await fn(wallet);
      update(id, "pend", label, "Waiting for confirmation");
      const r = await pub.waitForTransactionReceipt({ hash });
      const ex = chainById(chainId)?.explorer;
      if (r.status !== "success") throw new Error("Transaction reverted");
      update(id, "ok", label, "Confirmed", { href: ex ? `${ex}/tx/${hash}` : undefined });
      return r;
    } catch (e) {
      const msg = e instanceof Error ? (e as any).shortMessage ?? e.message.split("\n")[0] : String(e);
      update(id, "fail", `${label} failed`, msg);
      throw e;
    }
  }

  return { send, prepare };
}
