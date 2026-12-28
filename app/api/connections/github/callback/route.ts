import { NextRequest, NextResponse } from "next/server";
import { ENV } from "@/lib/env";
import { exchangeGithubCode, gh } from "@/lib/github";
import { patchConnections } from "@/lib/connections";
import { seal } from "@/lib/crypto";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const back = (q: string) => { const r = NextResponse.redirect(`${ENV.appUrl}/?${q}`); r.cookies.set("gh_state", "", { path: "/", maxAge: 0 }); return r; };
  if (!code || !state || state !== req.cookies.get("gh_state")?.value) return back("error=github_state");
  try {
    const token = await exchangeGithubCode(ENV.github.clientId, ENV.github.clientSecret, code, `${ENV.appUrl}/api/connections/github/callback`);
    const me = await gh(token).me();
    await patchConnections({ github: { ...me, token: seal(token), via: "oauth", at: Date.now() } });
    return back("connected=github");
  } catch (e) {
    return back(`error=${encodeURIComponent(e instanceof Error ? e.message : "github")}`);
  }
}
