"use client";
export async function api<T = any>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const r = await fetch(path, {
    ...init,
    method: init?.method ?? (init?.json !== undefined ? "POST" : "GET"),
    headers: { ...(init?.json !== undefined ? { "content-type": "application/json" } : {}), ...(init?.headers ?? {}) },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && typeof window !== "undefined") window.location.href = "/login";
  if (!r.ok) throw new Error(j.error ?? `Request failed (${r.status})`);
  return j as T;
}

export const short = (a?: string) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
export function fmtUsd(n: number | null | undefined) {
  if (n == null || !isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e9) return "$" + (a / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return "$" + (a / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return "$" + (a / 1e3).toFixed(1) + "K";
  return "$" + a.toFixed(2);
}
export function fmtPrice(n: number | null | undefined, unit = "$") {
  if (n == null || !(n > 0)) return "—";
  if (n >= 0.01) return unit + n.toFixed(4);
  const d = Math.min(14, -Math.floor(Math.log10(n)) + 2);
  return unit + n.toFixed(d);
}
/** Short price for chart axes: $37.61µ for tiny prices, so labels fit. */
export function fmtShort(n: number, unit = "$") {
  if (!(n > 0)) return unit + "0";
  if (n >= 1) return unit + n.toFixed(2);
  if (n >= 0.01) return unit + n.toFixed(4);
  if (n >= 1e-6) return unit + (n * 1e6).toFixed(2) + "µ";
  return unit + (n * 1e9).toFixed(2) + "n";
}
export function fmtNum(n: number) {
  if (n >= 1e12) return +(n / 1e12).toFixed(2) + "T";
  if (n >= 1e9) return +(n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return +(n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return +(n / 1e3).toFixed(1) + "K";
  return +n.toFixed(4) + "";
}
