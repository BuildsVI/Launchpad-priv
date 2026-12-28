import { NextRequest } from "next/server";
import { readLaunch } from "@/lib/onchain";
import { getProject, saveProject } from "@/lib/projects";
import { githubToken, vercelAuth } from "@/lib/connections";
import { gh } from "@/lib/github";
import { vc } from "@/lib/vercel";
import { siteFiles, tokenJson } from "@/lib/site";
import { chainById } from "@/lib/chains";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Called after the launch transaction: records the token from the on-chain event and updates the website.
export async function POST(req: NextRequest) {
  try {
    const { projectId, chainId, txHash } = await req.json();
    const p = await getProject(projectId);
    const l = await readLaunch(Number(chainId), txHash);
    const dex = chainById(Number(chainId))?.dexes.find((d) => d.router.toLowerCase() === l.router.toLowerCase());
    p.token = { chainId: Number(chainId), address: l.token, pair: l.pair, owner: l.owner, router: l.router, factory: l.factory, dex: dex?.name ?? "Uniswap V2", block: l.block, txHash, supply: l.supply, startPrice: l.startPrice, launchedAt: Date.now() };
    await saveProject(p);
    const notes: string[] = [];
    if (p.repo) {
      try { await gh(await githubToken()).pushFiles(p.repo.full, p.repo.branch, { "token.json": JSON.stringify(tokenJson(p), null, 2) + "\n" }, `Token live: ${l.token}`); }
      catch (e) { notes.push(`GitHub: ${e instanceof Error ? e.message : e}`); }
    }
    if (p.vercel && p.html) {
      try { const { token, teamId } = await vercelAuth(); await vc(token, teamId).deployFiles(p.vercel.projectName, siteFiles(p)); }
      catch (e) { notes.push(`Vercel: ${e instanceof Error ? e.message : e}`); }
    }
    return ok({ project: p, notes });
  } catch (e) { return fail(e); }
}
