import { NextRequest } from "next/server";
import { deleteProject, getProject, saveProject } from "@/lib/projects";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: NextRequest, { params }: Ctx) {
  try { return ok(await getProject((await params).id)); } catch (e) { return fail(e, 404); }
}

// Only name, ticker and html can be edited by hand from the UI.
export async function PUT(req: NextRequest, { params }: Ctx) {
  try {
    const p = await getProject((await params).id);
    const b = await req.json();
    if (typeof b.name === "string") p.name = b.name.slice(0, 40);
    if (typeof b.ticker === "string") p.ticker = b.ticker.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
    if (typeof b.html === "string") p.html = b.html;
    if (typeof b.image === "string") {
      if (b.image && (!b.image.startsWith("data:image/png;base64,") || b.image.length > 400_000)) throw new Error("Image must be a PNG under 300 KB");
      p.image = b.image || undefined;
    }
    return ok(await saveProject(p));
  } catch (e) { return fail(e); }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  try { await deleteProject((await params).id); return ok({ ok: true }); } catch (e) { return fail(e); }
}
