"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { slug } from "@/lib/site";
import type { DomainContact, Project } from "@/lib/types";
import { Icon } from "./Icon";
import { LOGO, LogoTile, useConnections } from "./Connections";
import { useToast } from "./Toasts";

type Step = { l: string; s: "todo" | "cur" | "done" | "fail" };
const CONTACT: [keyof DomainContact, string, string][] = [
  ["firstName", "First name", ""], ["lastName", "Last name", ""], ["email", "Email", "you@mail.com"], ["phone", "Phone", "+1.5555550100"],
  ["address1", "Address", ""], ["city", "City", ""], ["state", "State / province", ""], ["zip", "Postal code", ""], ["country", "Country (2 letters)", "US"],
];

export function ShipSheet({ p, onClose, onProject }: { p: Project; onClose: () => void; onProject: (p: Project) => void }) {
  const { conn, open } = useConnections();
  const { toast } = useToast();
  const [mode, setMode] = useState<"new" | "old">(p.repo ? "old" : "new");
  const [name, setName] = useState(p.repo?.full.split("/")[1] ?? slug(p.name || "token-site"));
  const [priv, setPriv] = useState(true);
  const [repos, setRepos] = useState<{ full: string; private: boolean }[]>([]);
  const [full, setFull] = useState(p.repo?.full ?? "");
  const [dq, setDq] = useState(slug(p.name || "").replace(/-/g, ""));
  const [domains, setDomains] = useState<{ domain: string; available: boolean; price?: number }[] | null>(null);
  const [own, setOwn] = useState("");
  const [contact, setContact] = useState<DomainContact | null>(null);
  const [needContact, setNeedContact] = useState<{ domain: string; price: number } | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const live = p.vercel?.url;

  useEffect(() => { if (conn?.github) api("/api/github/repos").then(setRepos).catch(() => {}); }, [conn?.github]);
  useEffect(() => { api<{ contact: DomainContact | null }>("/api/settings").then((r) => setContact(r.contact)).catch(() => {}); }, []);

  const search = async () => {
    setDomains(null); setErr("");
    try { setDomains(await api(`/api/domains?q=${encodeURIComponent(dq)}`)); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setDomains([]); }
  };

  const buy = async (domain: string, price: number) => {
    if (!contact) { setNeedContact({ domain, price }); return; }
    if (!confirm(`Buy ${domain} for $${price} on your Vercel account?`)) return;
    setBusy(true); setErr("");
    try {
      const r = await api<{ orderId: string }>("/api/domains", { json: { domain, price, projectId: p.id } });
      toast("ok", "Domain ordered", `${domain} · order ${r.orderId}`);
      onProject(await api(`/api/projects/${p.id}`));
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  const saveContact = async () => {
    try {
      const r = await api<{ contact: DomainContact }>("/api/settings", { method: "PUT", json: { contact: form } });
      setContact(r.contact);
      const n = needContact; setNeedContact(null);
      if (n) buy(n.domain, n.price);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };

  const ship = async () => {
    setBusy(true); setErr("");
    const list: Step[] = [
      { l: p.repo || mode === "old" ? `Push website to ${mode === "old" ? full : p.repo?.full}` : `Create repository ${conn?.github?.login}/${slug(name)}`, s: "cur" },
      { l: "Deploy on Vercel", s: "todo" },
      { l: "Wait until it is live", s: "todo" },
      ...(own ? [{ l: `Attach ${own}`, s: "todo" as const }] : []),
    ];
    const set = (i: number, s: Step["s"]) => { list[i] = { ...list[i], s }; if (s === "done" && list[i + 1]) list[i + 1] = { ...list[i + 1], s: "cur" }; setSteps([...list]); };
    setSteps([...list]);
    let i = 0;
    try {
      let r = await api<{ project: Project }>("/api/ship", { json: { projectId: p.id, step: "repo", mode: mode === "old" ? "select" : "create", name, private: priv, full } });
      onProject(r.project); set(i++, "done");
      const d = await api<{ project: Project; deploymentId: string }>("/api/ship", { json: { projectId: p.id, step: "deploy" } });
      onProject(d.project); set(i++, "done");
      for (let n = 0; n < 60; n++) {
        const st = await api<{ state: string; error?: string }>(`/api/ship?deployment=${d.deploymentId}`);
        if (st.state === "READY") break;
        if (st.state === "ERROR" || st.state === "CANCELED") throw new Error(st.error ?? `Deployment ${st.state.toLowerCase()}`);
        await new Promise((res) => setTimeout(res, 3000));
      }
      set(i++, "done");
      if (own) { r = await api("/api/ship", { json: { projectId: p.id, step: "domain", domain: own } }); onProject(r.project); set(i++, "done"); }
      toast("ok", "Website live", d.project.vercel?.url);
    } catch (e) {
      set(i, "fail");
      setErr(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  };

  const ready = !!conn?.github && !!conn?.vercel && (mode === "new" ? !!name : !!full);
  return (
    <div className="ov" style={{ justifyContent: "flex-end", alignItems: "stretch", padding: 14 }} onClick={onClose}>
      <aside className="sheet" role="dialog" aria-modal="true" aria-label="Ship your website" style={{ maxWidth: 480, overflowY: "auto", animationName: "slidein" }} onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div><h2 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: "-0.025em" }}>Ship your website</h2><span style={{ fontSize: 14, color: "var(--mute)" }}>Repo, deploy and domain, on your accounts.</span></div>
          <button className="b b-g ib" style={{ marginLeft: "auto" }} aria-label="Close" onClick={onClose}><Icon n="x" s={15} /></button>
        </div>

        <section className="solid" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, borderRadius: 18 }}>
          <div className="row"><LogoTile src={LOGO.github} size={30} /><span style={{ fontSize: 15, fontWeight: 600 }}>GitHub</span><span className={"tag " + (conn?.github ? "k" : "o")} style={{ marginLeft: "auto" }}>{conn?.github?.login ?? "Not connected"}</span></div>
          {!conn?.github ? <button className="b b-p" onClick={() => open("gh")}>Connect GitHub</button> : (
            <>
              <div className="seg" style={{ display: "flex" }}><button className={mode === "new" ? "on" : ""} style={{ flex: 1 }} onClick={() => setMode("new")}>Create repository</button><button className={mode === "old" ? "on" : ""} style={{ flex: 1 }} onClick={() => setMode("old")}>Select repository</button></div>
              {mode === "new" ? (
                <div className="row"><span className="mono" style={{ fontSize: 13, color: "var(--mute)" }}>{conn.github.login} /</span><input className="in mono" style={{ fontSize: 13, minHeight: 40 }} aria-label="Repository name" value={name} onChange={(e) => setName(e.target.value)} />
                  <label className="tag" style={{ cursor: "pointer" }}><input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} style={{ accentColor: "#0a0a0a" }} />Private</label></div>
              ) : (
                <select className="in" style={{ minHeight: 40 }} aria-label="Repository" value={full} onChange={(e) => setFull(e.target.value)}>
                  <option value="">Choose a repository…</option>
                  {repos.map((r) => <option key={r.full} value={r.full}>{r.full}{r.private ? " (private)" : ""}</option>)}
                </select>
              )}
              {p.repo && <a href={p.repo.url} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>{p.repo.full} <Icon n="ext" s={12} /></a>}
            </>
          )}
        </section>

        <section className="solid" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, borderRadius: 18 }}>
          <div className="row"><LogoTile src={LOGO.vercel} size={30} /><span style={{ fontSize: 15, fontWeight: 600 }}>Vercel</span><span className={"tag " + (conn?.vercel ? "k" : "o")} style={{ marginLeft: "auto" }}>{conn?.vercel ? conn.vercel.team ?? conn.vercel.user : "Not connected"}</span></div>
          {!conn?.vercel ? <button className="b b-p" onClick={() => open("vc")}>Connect Vercel</button>
            : <div className="note">Project <span className="mono" style={{ color: "var(--ink)" }}>{p.vercel?.projectName ?? slug(mode === "new" ? name : full.split("/")[1] ?? p.name)}</span>{p.vercel?.gitLinked ? " · linked to the repo, deploys on every push" : " · deployed straight from Launchpad"}</div>}
          {live && <a href={live} target="_blank" rel="noreferrer" style={{ fontSize: 13 }} className="row"><span className="dot pulse" />{live.replace("https://", "")} <Icon n="ext" s={12} /></a>}
        </section>

        <section className="solid" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, borderRadius: 18 }}>
          <div className="row"><span className="av" style={{ width: 30, height: 30, borderRadius: 9 }}><Icon n="globe" s={14} /></span><span style={{ fontSize: 15, fontWeight: 600 }}>Domain</span><span className="tag o" style={{ marginLeft: "auto" }}>Optional</span></div>
          <div className="row"><input className="in" style={{ minHeight: 40 }} aria-label="Search a domain" value={dq} onChange={(e) => setDq(e.target.value)} placeholder="Search a domain" onKeyDown={(e) => e.key === "Enter" && search()} /><button className="b b-s" onClick={search} disabled={!conn?.vercel}>Search</button></div>
          {domains && <div className="fade" style={{ display: "flex", flexDirection: "column" }}>
            {domains.length === 0 && <span className="note">No results.</span>}
            {domains.map((d) => (
              <div key={d.domain} className="row" style={{ padding: "10px 2px", borderTop: "1px solid var(--line)" }}>
                <span className="mono" style={{ fontSize: 13, flex: 1, color: d.available ? "var(--ink)" : "var(--faint)" }}>{d.domain}</span>
                <span style={{ fontSize: 13, color: "var(--mute)" }}>{d.available ? `$${d.price} / yr` : "Taken"}</span>
                <button className="b b-sm b-s" disabled={!d.available || busy || !p.vercel} title={!p.vercel ? "Ship once first" : ""} onClick={() => buy(d.domain, d.price!)}>Buy</button>
              </div>
            ))}
          </div>}
          {needContact && (
            <div className="fade" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="note">Domain registries need a registrant contact. It is saved once, in your private store.</span>
              <div className="grid2">{CONTACT.map(([k, l, ph]) => <label key={k}><span className="lbl">{l}</span><input className="in" style={{ minHeight: 38 }} placeholder={ph} value={form[k] ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>)}</div>
              <button className="b b-p" onClick={saveContact}>Save and buy {needContact.domain}</button>
            </div>
          )}
          <label><span className="lbl">Already own a domain? Attach it on ship</span><input className="in mono" style={{ minHeight: 40, fontSize: 13 }} placeholder="mytoken.xyz" value={own} onChange={(e) => setOwn(e.target.value.trim().toLowerCase())} /></label>
        </section>

        {steps && <section className="fade" style={{ display: "flex", flexDirection: "column", gap: 10, padding: "4px 2px" }}>
          {steps.map((s, i) => (
            <div key={i} className="step" style={{ color: s.s === "todo" ? "var(--mute)" : "var(--ink)" }}>
              {s.s === "done" && <span className="ck done"><Icon n="check" s={12} w={2} /></span>}
              {s.s === "cur" && <span style={{ width: 22, display: "inline-flex", justifyContent: "center" }}><span className="spin" /></span>}
              {s.s === "todo" && <span className="ck todo" />}
              {s.s === "fail" && <span className="ck todo" style={{ color: "#b00020" }}><Icon n="x" s={12} /></span>}
              {s.l}
            </div>
          ))}
        </section>}
        {err && <div className="err" role="alert">{err}</div>}

        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
          {live && !busy && <a className="b b-s" href="/launch" style={{ width: "100%" }}>Next: launch the token<Icon n="arrow" s={16} /></a>}
          <button className="b b-p b-lg" style={{ width: "100%" }} disabled={!ready || busy} onClick={ship}>{busy && <span className="spin" />}{!conn?.github || !conn?.vercel ? "Connect GitHub and Vercel to ship" : busy ? "Shipping…" : p.vercel ? "Ship update" : "Ship automatically"}</button>
          <span className="note" style={{ textAlign: "center" }}>Pushes index.html and token.json, deploys to production and attaches the domain.</span>
        </div>
      </aside>
    </div>
  );
}
