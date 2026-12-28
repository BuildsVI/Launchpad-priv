"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useAccount, useConnect, useDisconnect } from "wagmi";
import { api, short } from "@/lib/api";
import type { PublicConnections } from "@/lib/types";
import { Icon } from "./Icon";
import { useToast } from "./Toasts";

type Kind = "ai" | "gh" | "vc" | "wl";
type Ctx = { conn: PublicConnections | null; reload: () => Promise<void>; open: (k: Kind) => void };
const C = createContext<Ctx>({ conn: null, reload: async () => {}, open: () => {} });
export const useConnections = () => useContext(C);

export function ConnectionsProvider({ children }: { children: ReactNode }) {
  const [conn, setConn] = useState<PublicConnections | null>(null);
  const [modal, setModal] = useState<Kind | null>(null);
  const { toast } = useToast();
  const reload = useCallback(async () => { try { setConn(await api<PublicConnections>("/api/connections")); } catch { /* signed out */ } }, []);
  useEffect(() => {
    reload();
    const q = new URLSearchParams(window.location.search);
    const c = q.get("connected"), e = q.get("error");
    if (c) toast("ok", `${c === "github" ? "GitHub" : "Vercel"} connected`);
    if (e) toast("fail", "Connection failed", decodeURIComponent(e).replace(/_/g, " "));
    if (c || e) window.history.replaceState(null, "", window.location.pathname);
  }, [reload, toast]);
  return (
    <C.Provider value={{ conn, reload, open: setModal }}>
      {children}
      {modal && <ConnectModal kind={modal} conn={conn} onClose={() => setModal(null)} onChange={(c) => setConn(c)} />}
    </C.Provider>
  );
}

export const LOGO: Record<string, string> = {
  anthropic: "/logos/claude.png", github: "/logos/github.png", vercel: "/logos/vercel.png",
  metamask: "/logos/metamask.png", rabby: "/logos/rabby.png", phantom: "/logos/phantom.png",
};

export function LogoTile({ src, text, size = 34 }: { src?: string; text?: string; size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: 10, background: src ? "#fff" : "#f5f5f7", color: "#0b0b0c", boxShadow: "inset 0 0 0 1px var(--line)", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, fontSize: 11, fontWeight: 700 }}>
      {src ? <img src={src} alt="" style={{ width: size * 0.68, height: size * 0.68, objectFit: "contain", borderRadius: src.includes("vercel") ? 6 : 0 }} /> : text}
    </span>
  );
}

function Sheet({ title, sub, onClose, children }: { title: string; sub: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="ov" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: "-0.02em" }}>{title}</h2>
            <span style={{ fontSize: 14, color: "var(--mute)", lineHeight: 1.45 }}>{sub}</span>
          </div>
          <button className="b b-g ib" style={{ marginLeft: "auto" }} aria-label="Close" onClick={onClose}><Icon n="x" s={15} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Opt({ on, onClick, logo, text, name, sub }: { on: boolean; onClick: () => void; logo?: string; text?: string; name: string; sub: string }) {
  return (
    <button role="radio" aria-checked={on} className={"opt" + (on ? " on" : "")} onClick={onClick}>
      <LogoTile src={logo} text={text} />
      <span style={{ display: "flex", flexDirection: "column", gap: 1, flex: 1 }}><span style={{ fontSize: 14, fontWeight: 600 }}>{name}</span><span style={{ fontSize: 12.5, color: "var(--mute)" }}>{sub}</span></span>
      {on && <span className="ck done"><Icon n="check" s={12} w={2} /></span>}
    </button>
  );
}

const MODELS: Record<string, string[]> = {
  anthropic: ["claude-sonnet-5-5", "claude-opus-5-5", "claude-haiku-5-5"],
  openai: ["gpt-5", "gpt-5-mini"],
  compatible: [],
};

function ConnectModal({ kind, conn, onClose, onChange }: { kind: Kind; conn: PublicConnections | null; onClose: () => void; onChange: (c: PublicConnections) => void }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const run = async (fn: () => Promise<PublicConnections>, okMsg: string) => {
    setBusy(true); setErr("");
    try { const c = await fn(); onChange(c); toast("ok", okMsg); onClose(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };

  // ---------- AI
  const [prov, setProv] = useState<"anthropic" | "openai" | "compatible">(conn?.ai?.provider ?? "anthropic");
  const [key, setKey] = useState("");
  const [model, setModel] = useState(conn?.ai?.model ?? "");
  const [baseUrl, setBaseUrl] = useState(conn?.ai?.baseUrl ?? "");
  // ---------- tokens
  const [token, setToken] = useState("");
  const [teamId, setTeamId] = useState("");
  const [manual, setManual] = useState(false);
  // ---------- wallet
  const { connectors, connectAsync } = useConnect();
  const { address, isConnected } = useAccount();
  const { disconnect } = useDisconnect();

  if (kind === "ai") {
    return (
      <Sheet title="Connect your AI" sub="It writes the website and helps you along. The key is encrypted and only used from your server." onClose={onClose}>
        <div role="radiogroup" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <Opt on={prov === "anthropic"} onClick={() => setProv("anthropic")} logo={LOGO.anthropic} name="Claude" sub="Anthropic API key (console.anthropic.com)" />
          <Opt on={prov === "openai"} onClick={() => setProv("openai")} text="AI" name="ChatGPT" sub="OpenAI API key (platform.openai.com)" />
          <Opt on={prov === "compatible"} onClick={() => setProv("compatible")} text="+" name="Other model" sub="Any OpenAI-compatible endpoint" />
        </div>
        {prov === "compatible" && <label><span className="lbl">Base URL</span><input className="in mono" style={{ fontSize: 13 }} placeholder="https://api.together.xyz/v1" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} /></label>}
        <div className="grid2">
          <label><span className="lbl">Model</span><input className="in mono" style={{ fontSize: 13 }} list="models" placeholder={MODELS[prov][0] ?? "model id"} value={model} onChange={(e) => setModel(e.target.value)} /></label>
          <datalist id="models">{MODELS[prov].map((m) => <option key={m} value={m} />)}</datalist>
          <label><span className="lbl">API key</span><input className="in mono" type="password" style={{ fontSize: 13 }} placeholder={conn?.ai ? `saved ${conn.ai.hint}` : prov === "anthropic" ? "sk-ant-…" : "sk-…"} value={key} onChange={(e) => setKey(e.target.value)} /></label>
        </div>
        {err && <div className="err">{err}</div>}
        <button className="b b-p b-lg" disabled={busy} onClick={() => run(() => api("/api/connections/ai", { json: { provider: prov, key, model, baseUrl } }), "AI connected")}>{busy && <span className="spin" />}{busy ? "Testing the key…" : "Connect"}</button>
        {conn?.ai && <button className="b b-g" onClick={() => run(() => api("/api/connections/ai", { method: "DELETE" }), "AI disconnected")}>Disconnect {conn.ai.model}</button>}
      </Sheet>
    );
  }

  if (kind === "gh" || kind === "vc") {
    const isGh = kind === "gh";
    const oauth = isGh ? conn?.oauth.github : conn?.oauth.vercel;
    const current = isGh ? conn?.github && `${conn.github.login} · ${conn.github.via}` : conn?.vercel && `${conn.vercel.user}${conn.vercel.team ? ` · ${conn.vercel.team}` : ""} · ${conn.vercel.via}`;
    return (
      <Sheet title={isGh ? "Connect GitHub" : "Connect Vercel"} sub={isGh ? "Repos are created and pushed for you. Private by default." : "Projects, deployments and domains, from here."} onClose={onClose}>
        {current && <div className="opt on" style={{ cursor: "default" }}><LogoTile src={isGh ? LOGO.github : LOGO.vercel} /><span style={{ flex: 1, fontSize: 14 }}>Connected as <b style={{ fontWeight: 600 }}>{current}</b></span></div>}
        {oauth && <a className="b b-p b-lg" href={isGh ? "/api/connections/github/start" : "/api/connections/vercel/start"}><LogoTile src={isGh ? LOGO.github : LOGO.vercel} size={24} />Continue with {isGh ? "GitHub" : "Vercel"}</a>}
        {(!oauth || manual) ? (
          <div className="fade" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <label><span className="lbl">{isGh ? "Personal access token" : "Access token"}</span><input className="in mono" type="password" style={{ fontSize: 13 }} placeholder={isGh ? "github_pat_… or ghp_…" : "from vercel.com/account/tokens"} value={token} onChange={(e) => setToken(e.target.value)} /></label>
            {!isGh && <label><span className="lbl">Team ID (optional)</span><input className="in mono" style={{ fontSize: 13 }} placeholder="team_…  (empty = personal account)" value={teamId} onChange={(e) => setTeamId(e.target.value)} /></label>}
            <span className="note">{isGh ? "Classic token with the repo scope, or a fine-grained token with Contents and Administration: read and write." : "Create it at vercel.com/account/tokens with access to the team you deploy to."}</span>
            {err && <div className="err">{err}</div>}
            <button className={"b b-lg " + (oauth ? "b-s" : "b-p")} disabled={busy} onClick={() => run(() => api(isGh ? "/api/connections/github" : "/api/connections/vercel", { json: { token, teamId } }), `${isGh ? "GitHub" : "Vercel"} connected`)}>{busy && <span className="spin" />}Save token</button>
          </div>
        ) : <button className="b b-g" onClick={() => setManual(true)}>Use a token instead</button>}
        {current && <button className="b b-g" onClick={() => run(() => api(isGh ? "/api/connections/github" : "/api/connections/vercel", { method: "DELETE" }), "Disconnected")}>Disconnect</button>}
      </Sheet>
    );
  }

  // ---------- wallet
  const logoFor = (id: string, name: string) => {
    const k = (id + name).toLowerCase();
    if (k.includes("metamask")) return LOGO.metamask;
    if (k.includes("rabby")) return LOGO.rabby;
    if (k.includes("phantom")) return LOGO.phantom;
    return undefined;
  };
  const list = connectors.filter((c) => !(c.id === "injected" && connectors.some((o) => o.type === "injected" && o.id !== "injected")));
  return (
    <Sheet title="Connect wallet" sub="Your dev wallet signs launches and liquidity actions." onClose={onClose}>
      {isConnected && <div className="opt on" style={{ cursor: "default" }}><LogoTile text="✓" /><span style={{ flex: 1 }} className="mono">{short(address)}</span><button className="b b-s b-sm" onClick={() => { disconnect(); onClose(); }}>Disconnect</button></div>}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {list.map((c) => (
          <Opt key={c.uid} on={false} logo={c.icon && !logoFor(c.id, c.name) ? c.icon : logoFor(c.id, c.name)} text={c.name.slice(0, 2).toUpperCase()} name={c.name === "Injected" ? "Browser wallet" : c.name}
            sub={c.type === "walletConnect" ? "Scan with your phone" : c.type === "coinbaseWallet" ? "Extension or app" : "Browser extension"}
            onClick={async () => { setErr(""); try { await connectAsync({ connector: c }); toast("ok", "Wallet connected"); onClose(); } catch (e) { setErr(e instanceof Error ? e.message.split("\n")[0] : String(e)); } }} />
        ))}
      </div>
      {err && <div className="err">{err}</div>}
    </Sheet>
  );
}
