"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

type Kind = "sign" | "pend" | "ok" | "fail";
type T = { id: string; kind: Kind; title: string; sub?: string; href?: string };
type Ctx = { toast: (kind: Kind, title: string, sub?: string, opts?: { keep?: boolean; href?: string }) => string; update: (id: string, kind: Kind, title: string, sub?: string, opts?: { keep?: boolean; href?: string }) => void };

const C = createContext<Ctx>({ toast: () => "", update: () => {} });
export const useToast = () => useContext(C);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const drop = useCallback((id: string) => setItems((s) => s.filter((t) => t.id !== id)), []);
  const arm = useCallback((id: string, keep?: boolean) => {
    clearTimeout(timers.current[id]);
    if (!keep) timers.current[id] = setTimeout(() => drop(id), 5000);
  }, [drop]);
  const toast: Ctx["toast"] = useCallback((kind, title, sub, o) => {
    const id = Math.random().toString(36).slice(2);
    setItems((s) => [...s, { id, kind, title, sub, href: o?.href }].slice(-4));
    arm(id, o?.keep ?? (kind === "sign" || kind === "pend"));
    return id;
  }, [arm]);
  const update: Ctx["update"] = useCallback((id, kind, title, sub, o) => {
    setItems((s) => s.map((t) => (t.id === id ? { id, kind, title, sub, href: o?.href } : t)));
    arm(id, o?.keep ?? (kind === "sign" || kind === "pend"));
  }, [arm]);
  return (
    <C.Provider value={{ toast, update }}>
      {children}
      <div aria-live="polite" style={{ position: "fixed", right: 24, bottom: 24, zIndex: 80, display: "flex", flexDirection: "column", gap: 10, width: 340, maxWidth: "calc(100% - 48px)" }}>
        {items.map((t) => (
          <div key={t.id} className="glass toast" style={{ padding: "14px 14px 14px 16px", display: "flex", gap: 12, alignItems: "flex-start", borderRadius: 16, background: "rgba(255,255,255,0.9)" }}>
            {t.kind === "sign" && <span style={{ marginTop: 1 }}><Icon n="wallet" /></span>}
            {t.kind === "pend" && <span className="spin" style={{ marginTop: 2 }} />}
            {t.kind === "ok" && <span className="ck done" style={{ width: 18, height: 18 }}><Icon n="check" s={11} w={2} /></span>}
            {t.kind === "fail" && <span style={{ marginTop: 1 }}><Icon n="warn" /></span>}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{t.title}</div>
              {t.sub && <div style={{ fontSize: 13, color: "var(--mute)", marginTop: 2, wordBreak: "break-word" }}>{t.sub}</div>}
              {t.href && <a href={t.href} target="_blank" rel="noreferrer" style={{ fontSize: 13, fontWeight: 500, display: "inline-flex", gap: 4, alignItems: "center", marginTop: 6 }}>View on explorer <Icon n="ext" s={12} /></a>}
            </div>
            <button className="b b-g ib" style={{ width: 26, minHeight: 26 }} aria-label="Dismiss" onClick={() => drop(t.id)}><Icon n="x" s={13} /></button>
          </div>
        ))}
      </div>
    </C.Provider>
  );
}
