"use client";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Nav } from "@/components/Nav";
import { Icon } from "@/components/Icon";
import { ShipSheet } from "@/components/ShipSheet";
import { useConnections } from "@/components/Connections";
import { useToast } from "@/components/Toasts";
import { api } from "@/lib/api";
import { tokenJson, withRuntime } from "@/lib/site";
import type { Idea, Project } from "@/lib/types";

export default function StudioPage() {
  return <Suspense><Studio /></Suspense>;
}

function partialHtml(t: string) {
  const s = t.search(/<!doctype html|<html/i);
  return s >= 0 ? t.slice(s).replace(/```[\s\S]*$/, "") : "";
}

function Studio() {
  const q = useSearchParams();
  const router = useRouter();
  const id = q.get("p");
  const { conn, open } = useConnections();
  const { toast } = useToast();
  const [p, setP] = useState<Project | null>(null);
  const [list, setList] = useState<{ id: string; name: string; ticker: string; hasSite: boolean }[] | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<"" | "ideas" | "build" | "edit">("");
  const [live, setLive] = useState("");
  const [pick, setPick] = useState(-1);
  const [device, setDevice] = useState<"desk" | "mob">("desk");
  const [full, setFull] = useState(false);
  useEffect(() => { if (!full) return; const k = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [full]);
  const [ship, setShip] = useState(false);
  const [err, setErr] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (!id) { api("/api/projects").then(setList).catch(() => setList([])); return; }
    api<Project>(`/api/projects/${id}`).then(setP).catch((e) => setErr(e.message));
  }, [id]);

  const ideas = useCallback(async (text: string) => {
    if (!p) return;
    if (!conn?.ai) { open("ai"); return; }
    setBusy("ideas"); setErr(""); setPick(-1);
    setP({ ...p, chat: [...p.chat, { role: "user", content: text }] });
    try { setP(await api<Project>("/api/ai", { json: { projectId: p.id, task: "ideas", message: text } })); }
    catch (e) { setErr(e instanceof Error ? e.message : String(e)); setP(await api(`/api/projects/${p.id}`)); }
    finally { setBusy(""); }
  }, [p, conn?.ai, open]);

  const streamTask = useCallback(async (task: "build" | "edit", body: Record<string, unknown>) => {
    if (!p) return;
    if (!conn?.ai) { open("ai"); return; }
    setBusy(task); setErr(""); setLive("");
    try {
      const r = await fetch("/api/ai", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId: p.id, task, ...body }) });
      if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).error ?? "Request failed");
      const reader = r.body.getReader(), dec = new TextDecoder();
      let all = "", last = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        all += dec.decode(value, { stream: true });
        if (Date.now() - last > 700) { last = Date.now(); setLive(partialHtml(all)); }
      }
      const tail = all.slice(all.lastIndexOf("\u0000"));
      if (tail.startsWith("\u0000ERROR")) throw new Error(tail.slice(6));
      setP(await api(`/api/projects/${p.id}`));
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setP(await api(`/api/projects/${p.id}`).catch(() => p));
    } finally { setBusy(""); setLive(""); }
  }, [p, conn?.ai, open]);

  // first message from the dashboard composer
  useEffect(() => {
    const first = q.get("q");
    if (p && first && !started.current && p.chat.length === 0 && conn) { started.current = true; router.replace(`/studio?p=${p.id}`); ideas(first); }
  }, [p, q, conn, ideas, router]);

  const send = () => {
    const t = draft.trim();
    if (!t || busy) return;
    setDraft("");
    if (p?.html) { setP({ ...p, chat: [...p.chat, { role: "user", content: t }] }); streamTask("edit", { message: t }); } else ideas(t);
  };

  const saveMeta = async (patch: Partial<Project>) => { if (p) setP(await api(`/api/projects/${p.id}`, { method: "PUT", json: patch })); };
  const newProject = async () => { const r = await api<{ id: string }>("/api/projects", { json: {} }); router.push(`/studio?p=${r.id}`); };

  const lastIdeas = p ? p.chat.map((m) => m.kind).lastIndexOf("ideas") : -1;
  const preview = useMemo(() => {
    const html = busy === "build" || busy === "edit" ? live || p?.html || "" : p?.html ?? "";
    return html ? withRuntime(html, p ? tokenJson(p) : undefined) : "";
  }, [p, live, busy]);
  const split = !!p?.html || busy === "build";

  if (!id) {
    return (
      <>
        <Nav />
        <main style={{ maxWidth: 780, width: "100%", margin: "0 auto", padding: "56px 24px", display: "flex", flexDirection: "column", gap: 18 }}>
          <div className="row"><h1 style={{ margin: 0, fontSize: 28, fontWeight: 600, letterSpacing: "-0.035em" }}>Studio</h1><button className="b b-p b-sm" style={{ marginLeft: "auto" }} onClick={newProject}><Icon n="plus" s={14} />New website</button></div>
          <div className="glass" style={{ padding: 8 }}>
            {list === null && <div className="skel" style={{ height: 16, margin: 16, width: "40%" }} />}
            {list?.length === 0 && <div className="note" style={{ padding: 20 }}>No projects yet.</div>}
            {list?.map((x) => <Link key={x.id} href={`/studio?p=${x.id}`} className="plain row" style={{ padding: "12px 14px", borderRadius: 12 }}><span className="av l">{(x.name || "?").slice(0, 2).toUpperCase()}</span><b style={{ fontWeight: 600 }}>{x.name || "Untitled"}</b><span className="mono" style={{ color: "var(--mute)", fontSize: 12 }}>{x.ticker && `$${x.ticker}`}</span><span className="tag o" style={{ marginLeft: "auto" }}>{x.hasSite ? "Website" : "Idea"}</span></Link>)}
          </div>
        </main>
      </>
    );
  }

  const chat = p && (
    <>
      {p.chat.map((m, ix) => {
        if (m.role === "user") return <div key={ix} className="me reveal">{m.content}</div>;
        if (m.kind === "ideas" && m.ideas) {
          const isLast = ix === lastIdeas;
          return (
            <div key={ix} className="ai reveal"><span className="aim"><Icon n="spark" s={13} /></span>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1, minWidth: 0 }}>
                <span style={{ paddingTop: 2 }}>{m.content}</span>
                <div role="radiogroup" aria-label="Directions" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {m.ideas.map((d: Idea, i) => (
                    <button key={i} role="radio" aria-checked={isLast && pick === i} className={"dir" + (isLast && pick === i ? " on" : "")} onClick={() => isLast && setPick(i)} style={{ padding: "12px 14px", gap: 4 }}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{d.title}</span>
                      <span style={{ fontSize: 13, color: "var(--mute)", lineHeight: 1.45 }}>{d.summary}</span>
                      <span style={{ fontSize: 12, color: "var(--faint)", lineHeight: 1.4 }}>{d.style}</span>
                    </button>
                  ))}
                </div>
                {isLast && pick >= 0 && !busy && <button className="b b-p fade" style={{ alignSelf: "flex-start" }} onClick={() => streamTask("build", { idea: m.ideas![pick] })}><Icon n="spark" s={15} />{p.html ? "Rebuild" : "Build"} with {m.ideas[pick].title}</button>}
              </div>
            </div>
          );
        }
        return <div key={ix} className="ai reveal"><span className="aim"><Icon n="spark" s={13} /></span><div style={{ paddingTop: 2, whiteSpace: "pre-wrap" }}>{m.content}</div></div>;
      })}
      {busy === "ideas" && <div className="ai"><span className="aim"><Icon n="spark" s={13} /></span><span className="think" style={{ paddingTop: 10 }} aria-label="Thinking"><i /><i /><i /></span></div>}
      {(busy === "build" || busy === "edit") && (
        <div className="ai"><span className="aim"><Icon n="spark" s={13} /></span><div style={{ display: "flex", flexDirection: "column", gap: 9, paddingTop: 3 }}>
          {[["Writing the page", 1], ["Styling it", 4000], ["Rendering the preview", 15000]].map(([l, n]) => {
            const done = live.length > (n as number) * 2, cur = !done && live.length >= (n as number);
            return <div key={l as string} className="step" style={{ fontSize: 13, color: done || cur ? "var(--ink)" : "var(--mute)" }}>{done ? <span className="ck done" style={{ width: 18, height: 18 }}><Icon n="check" s={11} w={2} /></span> : cur || n === 1 ? <span style={{ width: 18, display: "inline-flex", justifyContent: "center" }}><span className="spin" /></span> : <span className="ck todo" style={{ width: 18, height: 18 }} />}{l}</div>;
          })}
        </div></div>
      )}
      {err && <div className="err" role="alert">{err}</div>}
    </>
  );

  const composer = (big: boolean) => (
    <div className="glass cmp" style={big ? { borderRadius: 24, padding: "18px 16px 14px 22px" } : undefined}>
      <label style={{ display: "flex" }}><span className="sr">Message</span>
        <textarea rows={big ? 3 : 2} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder={p?.html ? "Ask for a change…" : "A landing page for my token. Calm, black and white, one big headline…"} /></label>
      <div className="row">
        <button className="tag o" style={{ color: "var(--ink)", border: 0, cursor: "pointer", font: "inherit", fontSize: 12 }} onClick={() => open("ai")}><span className={conn?.ai ? "dot" : "dot off"} />{conn?.ai ? conn.ai.model : "Connect AI"}</button>
        <button className="b b-p ib" style={{ marginLeft: "auto" }} aria-label="Send" disabled={!!busy} onClick={send}><Icon n="send" s={16} w={1.8} /></button>
      </div>
    </div>
  );

  const meta = p && (
    <div className="row" style={{ gap: 8 }}>
      <input className="in" aria-label="Token name" placeholder="Token name" style={{ minHeight: 36, width: 170 }} defaultValue={p.name} key={"n" + p.name} onBlur={(e) => e.target.value !== p.name && saveMeta({ name: e.target.value })} />
      <input className="in mono" aria-label="Ticker" placeholder="TICKER" style={{ minHeight: 36, width: 100 }} defaultValue={p.ticker} key={"t" + p.ticker} onBlur={(e) => e.target.value !== p.ticker && saveMeta({ ticker: e.target.value })} />
    </div>
  );

  return (
    <>
      <Nav right={split ? <button className="b b-p b-sm" style={{ minHeight: 36 }} disabled={!p?.html || !!busy} onClick={() => setShip(true)}>Finish<Icon n="arrow" s={14} /></button> : undefined} />
      {!p ? <div className="note" style={{ padding: 40, textAlign: "center" }}>{err || "Loading…"}</div> : !split ? (
        <main style={{ maxWidth: 780, width: "100%", margin: "0 auto", padding: "0 24px", minHeight: "calc(100vh - 57px)", display: "flex", flexDirection: "column" }}>
          {p.chat.length === 0 && !busy ? (
            <div className="reveal" style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22, paddingBottom: 40 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, textAlign: "center" }}><span className="eyebrow">Design website</span><h1 style={{ margin: 0, fontSize: 34, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1.05 }}>Describe the website you want.</h1></div>
              {composer(true)}
              <div className="row" style={{ justifyContent: "center", flexWrap: "wrap" }}>{["Minimal token landing, black and white", "Memecoin with a mascot", "Docs-style protocol site"].map((s) => <button key={s} className="chip" onClick={() => ideas(s)}>{s}</button>)}</div>
            </div>
          ) : (
            <>
              <div style={{ padding: "24px 0 0" }}>{meta}</div>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 22, padding: "24px 0" }}>{chat}</div>
              <div style={{ position: "sticky", bottom: 0, paddingBottom: 24 }}>{composer(false)}</div>
            </>
          )}
        </main>
      ) : (
        <div style={{ height: "calc(100vh - 57px)", display: "flex", gap: 14, padding: "14px 24px 24px" }}>
          <aside className="glass" aria-label="Chat" style={{ width: 400, flexShrink: 0, display: "flex", flexDirection: "column", minHeight: 0 }}>
            <div style={{ padding: "14px 14px 0" }}>{meta}</div>
            <div style={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column-reverse" }}><div style={{ flex: "1 0 auto", display: "flex", flexDirection: "column", gap: 18, padding: "20px 18px" }}>{chat}</div></div>
            <div style={{ padding: "0 12px 12px" }}>{composer(false)}</div>
          </aside>
          <section className={"glass" + (full ? " pvfull" : "")} aria-label="Preview" style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: 0, padding: 10 }}>
            <div className="row" style={{ height: 44, flexShrink: 0, padding: "0 6px 8px" }}>
              <div className="seg" role="group" aria-label="Device" style={{ padding: 2 }}>
                <button className={device === "desk" ? "on" : ""} onClick={() => setDevice("desk")} aria-label="Desktop" style={{ minHeight: 30, padding: "0 10px" }}><Icon n="monitor" s={15} /></button>
                <button className={device === "mob" ? "on" : ""} onClick={() => setDevice("mob")} aria-label="Mobile" style={{ minHeight: 30, padding: "0 10px" }}><Icon n="phone" s={15} /></button>
              </div>
              <span className="mono" style={{ flex: 1, textAlign: "center", fontSize: 12, color: "var(--mute)" }}>{p.vercel?.url?.replace("https://", "") ?? "preview"}</span>
              <span className={"tag" + (busy ? "" : " k")}>{busy ? "Building…" : "Ready"}</span>
              <button className="b b-g ib" aria-label={full ? "Exit full screen" : "Full screen preview"} title={full ? "Exit full screen" : "Full screen preview"} aria-pressed={full} onClick={() => setFull((f) => !f)}><Icon n={full ? "collapse" : "expand"} s={15} /></button>
              {p.vercel?.url && <a className="b b-g ib" href={p.vercel.url} target="_blank" rel="noreferrer" aria-label="Open live site"><Icon n="ext" s={15} /></a>}
            </div>
            <div style={{ flex: 1, minHeight: 0, display: "flex", justifyContent: "center" }}>
              <div style={{ width: "100%", maxWidth: device === "mob" ? 390 : "100%", display: "flex", flexDirection: "column", borderRadius: 14, overflow: "hidden", background: "#fff", boxShadow: "0 0 0 1px var(--line), 0 10px 30px rgba(0,0,0,0.05)", transition: "max-width .4s cubic-bezier(.2,.7,.2,1)" }}>
                {preview ? <iframe className="preview" title="Website preview" sandbox="allow-scripts" srcDoc={preview} /> : (
                  <div style={{ flex: 1, padding: "64px 56px", display: "flex", flexDirection: "column", gap: 18 }}><div className="skel" style={{ height: 12, width: 120 }} /><div className="skel" style={{ height: 72, width: "72%", borderRadius: 14, marginTop: 24 }} /><div className="skel" style={{ height: 72, width: "48%", borderRadius: 14 }} /><div className="skel" style={{ height: 14, width: "44%", marginTop: 8 }} /></div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
      {ship && p && <ShipSheet p={p} onClose={() => setShip(false)} onProject={(np) => { setP(np); }} />}
    </>
  );
}
