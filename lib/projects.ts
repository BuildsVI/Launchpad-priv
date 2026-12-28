import "server-only";
import { randomUUID } from "node:crypto";
import { get, set } from "./store";
import type { Project } from "./types";

const KEY = "projects";
type All = Record<string, Project>;

export async function listProjects(): Promise<Project[]> {
  const all = (await get<All>(KEY)) ?? {};
  return Object.values(all).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<Project> {
  const p = ((await get<All>(KEY)) ?? {})[id];
  if (!p) throw new Error("Project not found");
  return p;
}

export async function saveProject(p: Project): Promise<Project> {
  const all = (await get<All>(KEY)) ?? {};
  all[p.id] = { ...p, updatedAt: Date.now() };
  await set(KEY, all);
  return all[p.id];
}

export async function createProject(init: Partial<Project>): Promise<Project> {
  const now = Date.now();
  return saveProject({ id: randomUUID().slice(0, 8), name: init.name ?? "", ticker: init.ticker ?? "", createdAt: now, updatedAt: now, chat: init.chat ?? [], ...init } as Project);
}

export async function deleteProject(id: string) {
  const all = (await get<All>(KEY)) ?? {};
  delete all[id];
  await set(KEY, all);
}
