"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useAccount } from "wagmi";
import { api, short } from "@/lib/api";
import { Icon, Mark } from "./Icon";
import { LOGO, useConnections } from "./Connections";

const LINKS = [["Dashboard", "/", "dash"], ["Studio", "/studio", "chat"], ["Contracts", "/contracts", "file"], ["Launch", "/launch", "launch"]] as const;
const TITLES: Record<string, string> = { "/": "Dashboard", "/studio": "Studio", "/contracts": "Contracts", "/launch": "Launch token", "/token": "Token" };
type Row = { id: string; name: string; ticker: string; token?: { chainId: number } };
const initials = (n: string) => (n || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function Sidebar() {
  const path = usePathname();
  const router = useRouter();
  const { conn, open } = useConnections();
  const { isConnected } = useAccount();
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => { api<Row[]>("/api/projects").then(setRows).catch(() => {}); }, [path]);
  const list = rows.filter((r) => !q || `${r.name} ${r.ticker}`.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  const conns: [string, string, boolean, "ai" | "gh" | "vc" | "wl"][] = [
    ["AI model", LOGO.anthropic, !!conn?.ai, "ai"], ["GitHub", LOGO.github, !!conn?.github, "gh"],
    ["Vercel", LOGO.vercel, !!conn?.vercel, "vc"], ["Wallet", LOGO.metamask, isConnected, "wl"],
  ];
  const logout = async () => { await fetch("/api/logout", { method: "POST" }); router.push("/login"); };
  return (
    <aside className="sb hide-sm" aria-label="Sidebar">
      <Link className="brand" href="/"><span className="logo"><Mark size={20} radius={6} /></span>Launchpad<span className="tag o" style={{ marginLeft: "auto", fontSize: 11 }}>Private</span></Link>
      <label className="sbs"><Icon n="search" s={14} /><span className="sr">Search tokens</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" /></label>
      <nav aria-label="Main" className="sbn">
        {LINKS.map(([l, h, i]) => {
          const on = h === "/" ? path === "/" : path.startsWith(h);
          return <Link key={h} className={"si" + (on ? " on" : "")} href={h} aria-current={on ? "page" : undefined}><Icon n={i} />{l}</Link>;
        })}
      </nav>
      {list.length > 0 && <div><div className="sbh">Tokens</div><div className="sbn">
        {list.map((r) => <Link key={r.id} className="si" href={r.token ? `/token?p=${r.id}` : `/studio?p=${r.id}`}><span className={"sav" + (r.token ? "" : " lg")} style={r.token ? undefined : { color: "#0b0b0c" }}>{initials(r.name)}</span><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name || "Untitled"}</span>{r.ticker && <span className="n">{r.ticker}</span>}</Link>)}
      </div></div>}
      <div><div className="sbh">Connections</div><div className="sbn">
        {conns.map(([n, src, on, k]) => <button key={k} className="si" style={{ border: 0, background: "transparent", font: "inherit", cursor: "pointer", textAlign: "left" }} onClick={() => open(k)}><span className="sav lg"><img src={src} alt="" /></span>{n}<span className={on ? "dot" : "dot off"} style={{ marginLeft: "auto" }} /><span className="sr">{on ? "connected" : "not connected"}</span></button>)}
      </div></div>
      <div className="sbf"><span className="sav" style={{ width: 28, height: 28, borderRadius: 8, fontSize: 10.5 }}><Icon n="lock" s={13} /></span><span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}><span style={{ fontSize: 13, fontWeight: 500 }}>Owner</span><span style={{ fontSize: 12, color: "var(--mute)" }}>Single-user workspace</span></span><button className="b b-g ib" style={{ marginLeft: "auto" }} aria-label="Lock Launchpad" title="Lock" onClick={logout}><Icon n="x" s={14} /></button></div>
    </aside>
  );
}

export function Nav({ right, crumb }: { right?: ReactNode; crumb?: string }) {
  const path = usePathname();
  const { conn, open } = useConnections();
  const { address, isConnected } = useAccount();
  const title = TITLES[path] ?? "Launchpad";
  return (
    <>
      <Sidebar />
      <header className="top">
        <div className="crumb">{crumb ? <><span>{title}</span><Icon n="right" s={12} /><b>{crumb}</b></> : <><span>Launchpad</span><Icon n="right" s={12} /><b>{title}</b></>}</div>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
          {right}
          <button className="b b-s b-sm" onClick={() => open("ai")}>
            {conn?.ai ? <>{conn.ai.provider === "anthropic" ? <img src={LOGO.anthropic} alt="" width={14} height={14} /> : <span className="dot" />}{conn.ai.provider === "anthropic" ? "Claude" : conn.ai.provider === "openai" ? "ChatGPT" : conn.ai.model}</> : <><span className="dot off" />Connect AI</>}
          </button>
          {isConnected
            ? <button className="b b-s b-sm" onClick={() => open("wl")}><Icon n="wallet" s={14} /><span className="mono" style={{ fontSize: 12.5 }}>{short(address)}</span></button>
            : <button className="b b-p b-sm" onClick={() => open("wl")}>Connect wallet</button>}
        </div>
      </header>
    </>
  );
}

/** The backdrop: a dark planet horizon with a launch trajectory ending in the Launchpad dot. */
export function Bg() {
  return (
    <div className="bgx" aria-hidden="true">
      <svg className="bgart" viewBox="0 0 1440 1000" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="pl" cx="0.38" cy="0.12" r="0.9"><stop offset="0" stopColor="#2a2a2f" /><stop offset="0.35" stopColor="#121215" /><stop offset="1" stopColor="#050506" /></radialGradient>
          <radialGradient id="atm" cx="0.5" cy="0.5" r="0.5"><stop offset="0.86" stopColor="#fff" stopOpacity="0" /><stop offset="0.93" stopColor="#fff" stopOpacity="0.16" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#fff" stopOpacity="0.95" /><stop offset="0.25" stopColor="#fff" stopOpacity="0.35" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
          <linearGradient id="tr" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.7" stopColor="#fff" stopOpacity="0.35" /><stop offset="1" stopColor="#fff" stopOpacity="0.9" /></linearGradient>
          <filter id="bl" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18" /></filter>
          <filter id="bl2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" /></filter>
        </defs>
        <rect width="1440" height="1000" fill="#060607" />
        <ellipse cx="1180" cy="1540" rx="1180" ry="1180" fill="url(#atm)" />
        <circle cx="1180" cy="1540" r="1080" fill="url(#pl)" />
        <circle cx="1180" cy="1540" r="1080" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2" filter="url(#bl2)" />
        <circle cx="1180" cy="1540" r="1080" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1" />
        <g fill="none" stroke="#fff">
          <ellipse cx="1180" cy="1540" rx="1300" ry="1020" strokeOpacity="0.06" transform="rotate(-14 1180 1540)" />
          <ellipse cx="1180" cy="1540" rx="1460" ry="1150" strokeOpacity="0.045" transform="rotate(-14 1180 1540)" />
          <path d="M 140 640 C 420 330 820 170 1290 140" stroke="url(#tr)" strokeWidth="1.5" strokeLinecap="round" />
        </g>
        <circle cx="1290" cy="140" r="120" fill="url(#sun)" filter="url(#bl)" />
        <circle cx="1290" cy="140" r="5" fill="#fff" />
      </svg>
    </div>
  );
}
