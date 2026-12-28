import "server-only";
import { HOSTS } from "./hosts";

// GitHub REST with the token from the connected account (OAuth or personal token).
export function gh(token: string) {
  const api = async (path: string, init?: RequestInit) => {
    const r = await fetch(`${HOSTS.githubApi}${path}`, {
      ...init,
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "content-type": "application/json", ...(init?.headers ?? {}) },
    });
    const text = await r.text();
    const j = text ? JSON.parse(text) : {};
    if (!r.ok) { const e = new Error(`GitHub: ${j.message ?? r.status}`) as Error & { status?: number }; e.status = r.status; throw e; }
    return j;
  };

  return {
    me: async () => { const u = await api("/user"); return { login: u.login as string, avatar: u.avatar_url as string }; },

    repos: async () => {
      const list = await api("/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member");
      return (list as any[]).map((r) => ({ full: r.full_name as string, private: !!r.private, branch: r.default_branch as string, pushed: r.pushed_at as string }));
    },

    /** Returns owner/name, creating it (private, with a first commit) when it does not exist. */
    ensureRepo: async (name: string, isPrivate = true) => {
      const { login } = await api("/user");
      try {
        const r = await api(`/repos/${login}/${name}`);
        return { full: r.full_name as string, branch: (r.default_branch as string) || "main", created: false };
      } catch (e: any) { if (e.status !== 404) throw e; }
      const r = await api("/user/repos", { method: "POST", body: JSON.stringify({ name, private: isPrivate, auto_init: true, description: "Token website, made with Launchpad" }) });
      return { full: r.full_name as string, branch: (r.default_branch as string) || "main", created: true };
    },

    repo: async (full: string) => {
      const r = await api(`/repos/${full}`);
      return { full: r.full_name as string, branch: (r.default_branch as string) || "main", id: r.id as number };
    },

    /** Adds/replaces files on top of the branch head in one commit (Git Data API). */
    pushFiles: async (full: string, branch: string, files: Record<string, string>, message: string) => {
      let head: string | undefined;
      let baseTree: string | undefined;
      try {
        const ref = await api(`/repos/${full}/git/ref/heads/${branch}`);
        head = ref.object.sha;
        baseTree = (await api(`/repos/${full}/git/commits/${head}`)).tree.sha;
      } catch (e: any) {
        if (e.status !== 404 && e.status !== 409) throw e; // empty repo: no branch yet
      }
      if (!head) {
        // An empty repository has no git database yet: the Contents API creates the first commit.
        await api(`/repos/${full}/contents/README.md`, { method: "PUT", body: JSON.stringify({ message: "Initial commit", content: Buffer.from("# Token website\n").toString("base64"), branch }) });
        const ref = await api(`/repos/${full}/git/ref/heads/${branch}`);
        head = ref.object.sha;
        baseTree = (await api(`/repos/${full}/git/commits/${head}`)).tree.sha;
      }
      const tree = [];
      for (const [path, content] of Object.entries(files)) {
        const b64 = content.startsWith("data:") ? content.slice(content.indexOf(",") + 1) : Buffer.from(content).toString("base64");
        const blob = await api(`/repos/${full}/git/blobs`, { method: "POST", body: JSON.stringify({ content: b64, encoding: "base64" }) });
        tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
      }
      const t = await api(`/repos/${full}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: baseTree, tree }) });
      const c = await api(`/repos/${full}/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: t.sha, parents: [head] }) });
      await api(`/repos/${full}/git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: c.sha }) });
      return c.sha as string;
    },
  };
}

export async function exchangeGithubCode(clientId: string, clientSecret: string, code: string, redirectUri: string) {
  const r = await fetch(`${HOSTS.github}/login/oauth/access_token`, {
    method: "POST",
    headers: { Accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`GitHub: ${j.error_description ?? j.error ?? "no token"}`);
  return j.access_token as string;
}
