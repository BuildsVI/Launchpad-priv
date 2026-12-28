import { NextRequest, NextResponse } from "next/server";
import { ENV } from "@/lib/env";
import { exchangeVercelCode, vc } from "@/lib/vercel";
import { patchConnections } from "@/lib/connections";
import { seal } from "@/lib/crypto";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const back = (q: string) => { const r = NextResponse.redirect(`${ENV.appUrl}/?${q}`); r.cookies.set("vc_state", "", { path: "/", maxAge: 0 }); return r; };
  const saved = req.cookies.get("vc_state")?.value;
  if (!code || (state && saved && state !== saved)) return back("error=vercel_state");
  try {
    const { token, teamId } = await exchangeVercelCode(ENV.vercel.clientId, ENV.vercel.clientSecret, code, `${ENV.appUrl}/api/connections/vercel/callback`);
    const me = await vc(token, teamId).me();
    await patchConnections({ vercel: { user: me.user, teamId, teamName: me.teamName, token: seal(token), via: "oauth", at: Date.now() } });
    return back("connected=vercel");
  } catch (e) {
    return back(`error=${encodeURIComponent(e instanceof Error ? e.message : "vercel")}`);
  }
}
