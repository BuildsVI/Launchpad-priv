import { NextRequest } from "next/server";
import { getAddress, type Address } from "viem";
import { get, update } from "@/lib/store";
import { client } from "@/lib/onchain";
import { platformKey } from "@/lib/chains";
import { launchFactory } from "@/lib/contracts.generated";
import { fail, ok } from "@/lib/http";
import type { PlatformContracts } from "@/lib/types";
export const dynamic = "force-dynamic";

// The shared, fixed contracts (LaunchFactory + LpLocker) per chain and DEX. Deployed once from the
// owner's wallet on the Contracts page; every launch on that chain then uses them.
export async function GET() {
  try { return ok((await get<PlatformContracts>("platform")) ?? {}); } catch (e) { return fail(e, 500); }
}

export async function POST(req: NextRequest) {
  try {
    const { chainId, factory } = await req.json();
    const pc = client(Number(chainId));
    const f = getAddress(String(factory)) as Address;
    const [router, locker] = await Promise.all([
      pc.readContract({ address: f, abi: launchFactory.abi, functionName: "router" }) as Promise<Address>,
      pc.readContract({ address: f, abi: launchFactory.abi, functionName: "locker" }) as Promise<Address>,
    ]);
    const key = platformKey(Number(chainId), router);
    const all = await update<PlatformContracts>("platform", {}, (cur) => ({ ...cur, [key]: { factory: f, locker, at: Date.now() } }));
    return ok(all);
  } catch (e) { return fail(e); }
}
