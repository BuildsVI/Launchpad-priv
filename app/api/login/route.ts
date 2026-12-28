import { NextRequest, NextResponse } from "next/server";
import { COOKIE, makeSession, samePassword } from "@/lib/session";
import { ENV } from "@/lib/env";

const tries = new Map<string, { n: number; at: number }>();

export async function POST(req: NextRequest) {
  if (!ENV.password) return NextResponse.json({ error: "Set LAUNCHPAD_PASSWORD in your environment" }, { status: 500 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "?";
  const t = tries.get(ip);
  if (t && t.n >= 5 && Date.now() - t.at < 15 * 60_000) return NextResponse.json({ error: "Too many attempts, wait 15 minutes." }, { status: 429 });
  const { password } = await req.json().catch(() => ({ password: "" }));
  await new Promise((r) => setTimeout(r, 500));
  if (!(await samePassword(String(password ?? ""), ENV.password))) {
    tries.set(ip, { n: (t?.n ?? 0) + 1, at: Date.now() });
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }
  tries.delete(ip);
  const s = await makeSession(ENV.sessionSecret);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, s.value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: s.maxAge });
  return res;
}
