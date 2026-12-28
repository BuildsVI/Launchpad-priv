import { NextRequest } from "next/server";
import { vc } from "@/lib/vercel";
import { patchConnections, publicView } from "@/lib/connections";
import { seal } from "@/lib/crypto";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";

// Access token fallback (vercel.com/account/tokens). Team ID is optional (personal account if empty).
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const token = String(b.token ?? "").trim();
    const teamId = String(b.teamId ?? "").trim() || undefined;
    if (!token) throw new Error("Paste a Vercel token");
    const me = await vc(token, teamId).me();
    return ok(publicView(await patchConnections({ vercel: { user: me.user, teamId, teamName: me.teamName, token: seal(token), via: "token", at: Date.now() } })));
  } catch (e) { return fail(e); }
}

export async function DELETE() {
  try { return ok(publicView(await patchConnections({}, "vercel"))); } catch (e) { return fail(e); }
}
