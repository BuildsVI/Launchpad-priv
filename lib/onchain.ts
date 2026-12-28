import "server-only";
import { createPublicClient, http, parseEventLogs, type Address } from "viem";
import { chainById } from "./chains";
import { launchFactory } from "./contracts.generated";

export function client(chainId: number) {
  const c = chainById(chainId);
  if (!c) throw new Error("Unsupported chain");
  return createPublicClient({ chain: c.viem, transport: http(c.rpc) });
}

/** Reads the Launched event from a launch transaction (so the server never trusts addresses sent by the browser). */
export async function readLaunch(chainId: number, txHash: `0x${string}`) {
  const pc = client(chainId);
  const r = await pc.waitForTransactionReceipt({ hash: txHash, timeout: 60_000 });
  if (r.status !== "success") throw new Error("The launch transaction failed");
  const ev = parseEventLogs({ abi: launchFactory.abi, logs: r.logs, eventName: "Launched" })[0];
  if (!ev) throw new Error("No Launched event in that transaction");
  const router = (await pc.readContract({ address: r.to as Address, abi: launchFactory.abi, functionName: "router" })) as Address;
  return { token: ev.args.token as Address, pair: ev.args.pair as Address, owner: ev.args.owner as Address, supply: (ev.args.supply as bigint).toString(), startPrice: Number(ev.args.poolEth as bigint) / Number(ev.args.poolTokens as bigint), block: r.blockNumber.toString(), router, factory: r.to as Address };
}
