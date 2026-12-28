import "server-only";
import type { DomainContact } from "./types";
import { HOSTS } from "./hosts";

// Vercel REST with the connected account's token (integration OAuth or personal token).
export function vc(token: string, teamId?: string) {
  const api = async (path: string, init?: RequestInit) => {
    const sep = path.includes("?") ? "&" : "?";
    const url = `${HOSTS.vercelApi}${path}${teamId ? `${sep}teamId=${teamId}` : ""}`;
    const r = await fetch(url, { ...init, cache: "no-store", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json", ...(init?.headers ?? {}) } });
    const text = await r.text();
    const j = text ? JSON.parse(text) : {};
    if (!r.ok) { const e = new Error(`Vercel: ${j?.error?.message ?? j?.message ?? r.status}`) as Error & { status?: number; code?: string }; e.status = r.status; e.code = j?.error?.code ?? j?.code; throw e; }
    return j;
  };

  return {
    me: async () => {
      const u = await api("/v2/user");
      let teamName: string | undefined;
      if (teamId) teamName = (await api(`/v2/teams/${teamId}`).catch(() => null))?.name;
      return { user: (u.user?.username ?? u.user?.email ?? "vercel") as string, teamName };
    },

    /** Finds or creates the project. Tries to link the GitHub repo; if Vercel's GitHub app cannot see it, the project is created unlinked. */
    ensureProject: async (name: string, repo?: string) => {
      try {
        const p = await api(`/v9/projects/${encodeURIComponent(name)}`);
        return { id: p.id as string, name: p.name as string, gitLinked: !!p.link };
      } catch (e: any) { if (e.status !== 404) throw e; }
      if (repo) {
        try {
          const p = await api("/v11/projects", { method: "POST", body: JSON.stringify({ name, framework: null, gitRepository: { type: "github", repo } }) });
          return { id: p.id as string, name: p.name as string, gitLinked: true };
        } catch { /* fall through: create without Git */ }
      }
      const p = await api("/v11/projects", { method: "POST", body: JSON.stringify({ name, framework: null }) });
      return { id: p.id as string, name: p.name as string, gitLinked: false };
    },

    /** Production deployment from the files themselves (works with or without the Git link). */
    deployFiles: async (project: string, files: Record<string, string>) => {
      const d = await api("/v13/deployments?skipAutoDetectionConfirmation=1", {
        method: "POST",
        body: JSON.stringify({
          name: project, project, target: "production",
          files: Object.entries(files).map(([file, data]) => data.startsWith("data:") ? { file, data: data.slice(data.indexOf(",") + 1), encoding: "base64" } : { file, data }),
          projectSettings: { framework: null, buildCommand: null, outputDirectory: null, installCommand: null },
        }),
      });
      return { id: d.id as string, url: `https://${d.url}` };
    },

    deployment: async (id: string) => {
      const d = await api(`/v13/deployments/${id}`);
      return { state: (d.readyState ?? d.status) as string, url: `https://${d.url}`, alias: (d.alias ?? []) as string[], error: d.errorMessage as string | undefined };
    },

    searchDomains: async (names: string[]) => {
      const j = await api("/v1/registrar/domains/search", { method: "POST", body: JSON.stringify({ domains: names }) });
      return (j.results ?? []) as { domain: string; available: boolean; price?: number; renewalPrice?: number; years?: number; premium?: boolean }[];
    },

    buyDomain: async (domain: string, expectedPrice: number, contact: DomainContact) => {
      return api(`/v1/registrar/domains/${encodeURIComponent(domain)}/buy`, {
        method: "POST",
        body: JSON.stringify({ autoRenew: true, years: 1, expectedPrice, contactInformation: contact }),
      }) as Promise<{ orderId: string }>;
    },

    order: (orderId: string) => api(`/v1/registrar/orders/${orderId}`),

    addDomain: async (projectId: string, domain: string) => {
      const d = await api(`/v10/projects/${projectId}/domains`, { method: "POST", body: JSON.stringify({ name: domain }) }).catch(async (e: any) => {
        if (e.code === "domain_already_in_use" || e.status === 409) return api(`/v9/projects/${projectId}/domains/${domain}`);
        throw e;
      });
      return { name: d.name as string, verified: !!d.verified, verification: (d.verification ?? []) as unknown[] };
    },
  };
}

export async function exchangeVercelCode(clientId: string, clientSecret: string, code: string, redirectUri: string) {
  const r = await fetch(`${HOSTS.vercelApi}/v2/oauth/access_token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`Vercel: ${j.error_description ?? j.error ?? "no token"}`);
  return { token: j.access_token as string, teamId: (j.team_id ?? undefined) as string | undefined };
}
