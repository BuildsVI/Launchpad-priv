import { NextRequest } from "next/server";
import { githubToken, vercelAuth } from "@/lib/connections";
import { gh } from "@/lib/github";
import { vc } from "@/lib/vercel";
import { getProject, saveProject } from "@/lib/projects";
import { siteFiles, slug } from "@/lib/site";
import { fail, ok } from "@/lib/http";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// step "repo": create or select a repo and push the site | "deploy": Vercel project + production deploy | "domain": attach a domain
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const p = await getProject(b.projectId);

    if (b.step === "repo") {
      const g = gh(await githubToken());
      const repo = b.mode === "select" ? await g.repo(String(b.full)) : await g.ensureRepo(slug(String(b.name || p.name || "token-site")), b.private !== false);
      const sha = await g.pushFiles(repo.full, repo.branch, siteFiles(p), p.repo ? "Update website (Launchpad)" : `${p.name || "Token"} website (Launchpad)`);
      p.repo = { full: repo.full, branch: repo.branch, url: `https://github.com/${repo.full}` };
      return ok({ project: await saveProject(p), sha });
    }

    if (b.step === "deploy") {
      const { token, teamId } = await vercelAuth();
      const v = vc(token, teamId);
      const name = p.vercel?.projectName ?? slug(p.repo?.full.split("/")[1] ?? p.name);
      const proj = p.vercel ? { id: p.vercel.projectId, name: p.vercel.projectName, gitLinked: !!p.vercel.gitLinked } : await v.ensureProject(name, p.repo?.full);
      const d = await v.deployFiles(proj.name, siteFiles(p));
      p.vercel = { projectId: proj.id, projectName: proj.name, url: p.domain ? `https://${p.domain}` : `https://${proj.name}.vercel.app`, deploymentId: d.id, gitLinked: proj.gitLinked };
      return ok({ project: await saveProject(p), deploymentId: d.id });
    }

    if (b.step === "domain") {
      if (!p.vercel) throw new Error("Deploy first");
      const domain = String(b.domain ?? "").trim().toLowerCase();
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new Error("Invalid domain");
      const { token, teamId } = await vercelAuth();
      const r = await vc(token, teamId).addDomain(p.vercel.projectId, domain);
      p.domain = domain;
      p.vercel.url = `https://${domain}`;
      return ok({ project: await saveProject(p), domain: r });
    }
    throw new Error("Unknown step");
  } catch (e) { return fail(e); }
}

export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("deployment");
    if (!id) throw new Error("deployment id");
    const { token, teamId } = await vercelAuth();
    return ok(await vc(token, teamId).deployment(id));
  } catch (e) { return fail(e); }
}
