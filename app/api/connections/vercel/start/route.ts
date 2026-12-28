import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { ENV } from "@/lib/env";
export const dynamic = "force-dynamic";

// Vercel integration install flow: the user picks the account/team, Vercel redirects back with a code.
export async function GET() {
  if (!ENV.vercel.slug) return NextResponse.redirect(`${ENV.appUrl}/?error=vercel_oauth_not_configured`);
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(`https://vercel.com/integrations/${ENV.vercel.slug}/new?state=${state}`);
  res.cookies.set("vc_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 900 });
  return res;
}
