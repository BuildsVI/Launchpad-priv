"use client";
import { useState } from "react";
import { Mark } from "@/components/Icon";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pw) return;
    setBusy(true); setErr("");
    const r = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) window.location.href = "/"; else { setErr(j.error ?? "Error"); setPw(""); }
  };
  return (
    <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <form onSubmit={submit} className="glass reveal" style={{ width: "100%", maxWidth: 400, padding: "40px 36px 32px", display: "flex", flexDirection: "column", gap: 22, borderRadius: 24 }}>
        <div className="row" style={{ fontWeight: 600, fontSize: 17 }}><Mark />Launchpad</div>
        <div><h1 style={{ margin: 0, fontSize: 30, fontWeight: 600, letterSpacing: "-0.03em" }}>Private access</h1><p style={{ margin: "6px 0 0", color: "var(--mute)", fontSize: 15 }}>Enter your password to continue.</p></div>
        <label><span className="lbl">Password</span><input className="in" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus /></label>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="b b-p b-lg" disabled={busy}>{busy && <span className="spin" />}Enter</button>
      </form>
    </main>
  );
}
