import { NextRequest } from "next/server";
import { parseAbiItem, type Address } from "viem";
import { client } from "@/lib/onchain";
import { getProject } from "@/lib/projects";
import { DEAD } from "@/lib/chains";
import { pairAbi } from "@/lib/abis";
import { launchFactory, lpLocker } from "@/lib/contracts.generated";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SWAP = parseAbiItem("event Swap(address indexed sender, uint256 amount0In, uint256 amount1In, uint256 amount0Out, uint256 amount1Out, address indexed to)");
const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const STEP = 5_000n;
const MAX_BLOCKS = 400_000n;

async function logsInChunks<T>(from: bigint, to: bigint, fetch: (a: bigint, b: bigint) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  const ranges: [bigint, bigint][] = [];
  for (let a = from; a <= to; a += STEP) ranges.push([a, a + STEP - 1n > to ? to : a + STEP - 1n]);
  for (let i = 0; i < ranges.length; i += 6) {
    const part = await Promise.all(ranges.slice(i, i + 6).map(([a, b]) => fetch(a, b)));
    for (const p of part) out.push(...p);
  }
  return out;
}

// Market data for a launched token, straight from the chain: trades (for candles), reserves, LP split, holders.
export async function GET(req: NextRequest) {
  try {
    const p = await getProject(req.nextUrl.searchParams.get("projectId") ?? "");
    const t = p.token;
    if (!t) throw new Error("Not launched yet");
    const pc = client(t.chainId);
    const latest = await pc.getBlockNumber();
    const launchBlock = BigInt(t.block);
    const from = latest - launchBlock > MAX_BLOCKS ? latest - MAX_BLOCKS : launchBlock;

    const [token0, reserves, lpTotal, lpDead, lpOwner, locker, b0, b1] = await Promise.all([
      pc.readContract({ address: t.pair, abi: pairAbi, functionName: "token0" }) as Promise<Address>,
      pc.readContract({ address: t.pair, abi: pairAbi, functionName: "getReserves" }) as Promise<readonly [bigint, bigint, number]>,
      pc.readContract({ address: t.pair, abi: pairAbi, functionName: "totalSupply" }) as Promise<bigint>,
      pc.readContract({ address: t.pair, abi: pairAbi, functionName: "balanceOf", args: [DEAD] }) as Promise<bigint>,
      pc.readContract({ address: t.pair, abi: pairAbi, functionName: "balanceOf", args: [t.owner] }) as Promise<bigint>,
      pc.readContract({ address: t.factory, abi: launchFactory.abi, functionName: "locker" }) as Promise<Address>,
      pc.getBlock({ blockNumber: from }),
      pc.getBlock({ blockNumber: latest }),
    ]);
    const tokenIs0 = token0.toLowerCase() === t.address.toLowerCase();
    const [rT, rN] = tokenIs0 ? [reserves[0], reserves[1]] : [reserves[1], reserves[0]];
    const priceNative = Number(rT) > 0 ? Number(rN) / Number(rT) : 0;
    const supply = Number(BigInt(t.supply)) / 1e18;
    if (req.nextUrl.searchParams.get("lite")) return ok({ chainId: t.chainId, priceNative, reserves: { token: Number(rT) / 1e18, native: Number(rN) / 1e18 }, supply });

    // LP locks (by the locker contract, filtered to this pair)
    const ids = (await pc.readContract({ address: locker, abi: lpLocker.abi, functionName: "locksOf", args: [t.pair] })) as readonly bigint[];
    const locks = await Promise.all(ids.map(async (id) => {
      const l = (await pc.readContract({ address: locker, abi: lpLocker.abi, functionName: "locks", args: [id] })) as readonly [Address, Address, bigint, bigint, boolean];
      return { id: id.toString(), owner: l[1], amount: l[2].toString(), unlockAt: Number(l[3]), withdrawn: l[4] };
    }));

    const t0 = Number(b0.timestamp), t1 = Number(b1.timestamp), span = Number(latest - from) || 1;
    const tsOf = (bn: bigint) => Math.round(t0 + ((Number(bn - from)) / span) * (t1 - t0));

    const swaps = await logsInChunks(from, latest, (a, b) => pc.getLogs({ address: t.pair, event: SWAP, fromBlock: a, toBlock: b }));
    const trades = swaps.map((l) => {
      const { amount0In, amount1In, amount0Out, amount1Out, to } = l.args as any;
      const tokIn = tokenIs0 ? amount0In : amount1In, tokOut = tokenIs0 ? amount0Out : amount1Out;
      const natIn = tokenIs0 ? amount1In : amount0In, natOut = tokenIs0 ? amount1Out : amount0Out;
      const buy = natIn > 0n;
      const nat = Number(buy ? natIn : natOut) / 1e18, tok = Number(buy ? tokOut : tokIn) / 1e18;
      return { t: tsOf(l.blockNumber!), block: Number(l.blockNumber), side: buy ? "buy" : "sell", native: nat, tokens: tok, price: tok > 0 ? nat / tok : 0, to: to as string, tx: l.transactionHash };
    });

    const transfers = await logsInChunks(from, latest, (a, b) => pc.getLogs({ address: t.address, event: TRANSFER, fromBlock: a, toBlock: b }));
    const bal = new Map<string, bigint>();
    for (const l of transfers) {
      const { from: f, to: d, value } = l.args as any;
      bal.set(f.toLowerCase(), (bal.get(f.toLowerCase()) ?? 0n) - value);
      bal.set(d.toLowerCase(), (bal.get(d.toLowerCase()) ?? 0n) + value);
    }
    const skip = new Set([t.pair.toLowerCase(), DEAD.toLowerCase(), "0x0000000000000000000000000000000000000000", t.factory.toLowerCase(), t.router.toLowerCase()]);
    const holders = [...bal.entries()].filter(([a, v]) => v > 0n && !skip.has(a)).length;

    return ok({
      chainId: t.chainId,
      latestBlock: Number(latest),
      priceNative,
      reserves: { token: Number(rT) / 1e18, native: Number(rN) / 1e18 },
      supply,
      lp: { total: lpTotal.toString(), dead: lpDead.toString(), owner: lpOwner.toString(), locker, locks },
      holders,
      trades,
      partial: from > launchBlock,
    });
  } catch (e) { return fail(e); }
}
