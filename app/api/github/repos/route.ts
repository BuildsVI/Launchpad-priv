import { githubToken } from "@/lib/connections";
import { gh } from "@/lib/github";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return ok(await gh(await githubToken()).repos()); } catch (e) { return fail(e); }
}
