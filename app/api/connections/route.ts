import { loadConnections, publicView } from "@/lib/connections";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return ok(publicView(await loadConnections())); } catch (e) { return fail(e, 500); }
}
