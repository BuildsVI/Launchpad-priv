import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, validSession } from "./lib/session";

// The whole app is private. Only the login page and its API are open.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/login" || pathname === "/api/login") return NextResponse.next();
  const secret = (process.env.SESSION_SECRET || process.env.LAUNCHPAD_PASSWORD || "").trim();
  if (await validSession(secret, req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|logos/).*)"] };
