import "server-only";
import { get, set } from "./store";
import { open } from "./crypto";
import { ENV } from "./env";
import type { PublicConnections, StoredConnections } from "./types";

const KEY = "connections";

export const loadConnections = async () => (await get<StoredConnections>(KEY)) ?? {};
export const saveConnections = (c: StoredConnections) => set(KEY, c);

export async function patchConnections(patch: Partial<StoredConnections>, remove?: keyof StoredConnections) {
  const c = { ...(await loadConnections()), ...patch };
  if (remove) delete c[remove];
  return saveConnections(c);
}

export function publicView(c: StoredConnections): PublicConnections {
  return {
    ai: c.ai && { provider: c.ai.provider, model: c.ai.model, baseUrl: c.ai.baseUrl, hint: c.ai.hint },
    github: c.github && { login: c.github.login, avatar: c.github.avatar, via: c.github.via },
    vercel: c.vercel && { user: c.vercel.user, team: c.vercel.teamName, via: c.vercel.via },
    oauth: {
      github: !!(ENV.github.clientId && ENV.github.clientSecret),
      vercel: !!(ENV.vercel.slug && ENV.vercel.clientId && ENV.vercel.clientSecret),
    },
  };
}

export async function githubToken() {
  const c = await loadConnections();
  if (!c.github) throw new Error("Connect GitHub first");
  return open(c.github.token);
}

export async function vercelAuth() {
  const c = await loadConnections();
  if (!c.vercel) throw new Error("Connect Vercel first");
  return { token: open(c.vercel.token), teamId: c.vercel.teamId };
}

export async function aiAuth() {
  const c = await loadConnections();
  if (!c.ai) throw new Error("Connect an AI model first");
  return { ...c.ai, key: open(c.ai.key) };
}
