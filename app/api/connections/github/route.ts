import { NextRequest } from "next/server";
import { gh } from "@/lib/github";
import { patchConnections, publicView } from "@/lib/connections";
import { seal } from "@/lib/crypto";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";

// Personal access token fallback (classic with `repo`, or fine-grained with Contents + Administration write).
export async function POST(req: NextRequest) {
  try {
    const { token } = await req.json();
    const t = String(token ?? "").trim();
    if (!t) throw new Error("Paste a GitHub token");
    const me = await gh(t).me();
    return ok(publicView(await patchConnections({ github: { ...me, token: seal(t), via: "token", at: Date.now() } })));
  } catch (e) { return fail(e); }
}

export async function DELETE() {
  try { return ok(publicView(await patchConnections({}, "github"))); } catch (e) { return fail(e); }
}
