import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { ENV } from "./env";

// Tiny JSON key-value store.
// Production: Upstash Redis / Vercel KV over REST (KV_REST_API_URL + KV_REST_API_TOKEN).
// Local dev without those: a JSON file in .data/ (git-ignored).

const PREFIX = "lp:";
const FILE = path.join(process.cwd(), ".data", "store.json");

async function kv(cmd: (string | number)[]): Promise<any> {
  const r = await fetch(ENV.kvUrl, {
    method: "POST",
    headers: { Authorization: `Bearer ${ENV.kvToken}`, "content-type": "application/json" },
    body: JSON.stringify(cmd),
    cache: "no-store",
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(`Store: ${j.error ?? r.status}`);
  return j.result;
}

async function readFile(): Promise<Record<string, unknown>> {
  try { return JSON.parse(await fs.readFile(FILE, "utf8")); } catch { return {}; }
}

export const usingKv = () => !!(ENV.kvUrl && ENV.kvToken);

export async function get<T>(key: string): Promise<T | null> {
  if (usingKv()) {
    const raw = await kv(["GET", PREFIX + key]);
    return raw ? (JSON.parse(raw) as T) : null;
  }
  if (process.env.VERCEL) throw new Error("Add a KV store (Upstash Redis) to this Vercel project — see README");
  return ((await readFile())[key] as T) ?? null;
}

export async function set<T>(key: string, value: T): Promise<T> {
  if (usingKv()) { await kv(["SET", PREFIX + key, JSON.stringify(value)]); return value; }
  if (process.env.VERCEL) throw new Error("Add a KV store (Upstash Redis) to this Vercel project — see README");
  const all = await readFile();
  all[key] = value;
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  await fs.writeFile(FILE, JSON.stringify(all, null, 2));
  return value;
}

export async function update<T>(key: string, fallback: T, fn: (cur: T) => T): Promise<T> {
  return set(key, fn((await get<T>(key)) ?? fallback));
}
