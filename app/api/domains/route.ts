import { NextRequest } from "next/server";
import { vercelAuth } from "@/lib/connections";
import { vc } from "@/lib/vercel";
import { get } from "@/lib/store";
import { getProject, saveProject } from "@/lib/projects";
import { fail, ok } from "@/lib/http";
import type { DomainContact } from "@/lib/types";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TLDS = ["com", "xyz", "io", "app", "fun", "net"];

export async function GET(req: NextRequest) {
  try {
    const q = (req.nextUrl.searchParams.get("q") ?? "").toLowerCase().trim().replace(/^https?:\/\//, "");
    const base = q.includes(".") ? [q] : TLDS.map((t) => `${q.replace(/[^a-z0-9-]/g, "")}.${t}`);
    if (!q || base[0].startsWith(".")) throw new Error("Type a name");
    const { token, teamId } = await vercelAuth();
    return ok(await vc(token, teamId).searchDomains(base));
  } catch (e) { return fail(e); }
}

// Buys a domain through Vercel (charged to the connected Vercel account) and attaches it to the project.
export async function POST(req: NextRequest) {
  try {
    const { domain, price, projectId } = await req.json();
    const contact = await get<DomainContact>("contact");
    if (!contact) throw new Error("Add your registrant contact in Settings first (required by domain registries)");
    const { token, teamId } = await vercelAuth();
    const v = vc(token, teamId);
    const order = await v.buyDomain(String(domain), Number(price), contact);
    let attached = null;
    if (projectId) {
      const p = await getProject(projectId);
      if (p.vercel) {
        attached = await v.addDomain(p.vercel.projectId, String(domain)).catch(() => null);
        p.domain = String(domain);
        p.vercel.url = `https://${domain}`;
        await saveProject(p);
      }
    }
    return ok({ orderId: order.orderId, attached });
  } catch (e) { return fail(e); }
}
