import { NextRequest } from "next/server";
import { createProject, listProjects } from "@/lib/projects";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";

const summary = (p: any) => ({ id: p.id, name: p.name, ticker: p.ticker, updatedAt: p.updatedAt, hasSite: !!p.html, repo: p.repo, vercel: p.vercel, domain: p.domain, token: p.token });

export async function GET() {
  try { return ok((await listProjects()).map(summary)); } catch (e) { return fail(e, 500); }
}

export async function POST(req: NextRequest) {
  try {
    const b = await req.json().catch(() => ({}));
    return ok(await createProject({ name: String(b.name ?? "").slice(0, 40), ticker: String(b.ticker ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) }));
  } catch (e) { return fail(e); }
}
