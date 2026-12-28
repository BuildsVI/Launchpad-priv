import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { ENV } from "@/lib/env";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!ENV.github.clientId) return NextResponse.redirect(`${ENV.appUrl}/?error=github_oauth_not_configured`);
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", ENV.github.clientId);
  url.searchParams.set("redirect_uri", `${ENV.appUrl}/api/connections/github/callback`);
  url.searchParams.set("scope", "repo read:user");
  url.searchParams.set("state", state);
  const res = NextResponse.redirect(url);
  res.cookies.set("gh_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return res;
}
