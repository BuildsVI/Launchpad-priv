import { NextRequest } from "next/server";
import { get, set } from "@/lib/store";
import { fail, ok } from "@/lib/http";
import type { DomainContact } from "@/lib/types";
export const dynamic = "force-dynamic";

const FIELDS: (keyof DomainContact)[] = ["firstName", "lastName", "email", "phone", "address1", "city", "state", "zip", "country"];

export async function GET() {
  try { return ok({ contact: await get<DomainContact>("contact") }); } catch (e) { return fail(e, 500); }
}

export async function PUT(req: NextRequest) {
  try {
    const b = await req.json();
    const c = {} as DomainContact;
    for (const f of FIELDS) {
      const v = String(b?.contact?.[f] ?? "").trim();
      if (!v) throw new Error(`Missing ${f}`);
      c[f] = v;
    }
    if (!/^\+[1-9]\d{0,2}\.?\d{6,14}$/.test(c.phone)) throw new Error("Phone must look like +1.5555550100");
    if (!/^[A-Z]{2}$/.test(c.country.toUpperCase())) throw new Error("Country must be a 2-letter code, e.g. US");
    c.country = c.country.toUpperCase();
    return ok({ contact: await set("contact", c) });
  } catch (e) { return fail(e); }
}
