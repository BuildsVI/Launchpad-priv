"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAccount } from "wagmi";
import { Nav } from "@/components/Nav";
import { Icon } from "@/components/Icon";
import { LOGO, LogoTile, useConnections } from "@/components/Connections";
import { api, fmtPrice, fmtUsd, short } from "@/lib/api";
import { chainById } from "@/lib/chains";
import { usePrices } from "@/lib/usePrices";

const W = 560, H = 470, NW = 208, NH = 108, HB = 120, cx = W / 2, cy = H / 2;
type NodeK = "ai" | "gh" | "wl" | "vc";
const NODES: [NodeK, string, number, number][] = [["ai", "AI model", 0, 0], ["gh", "GitHub", W - NW, 0], ["wl", "Wallet", 0, H - NH], ["vc", "Vercel", W - NW, H - NH]];

function leg(x: number, y: number) {
  const top = y === 0, sx = cx + (x === 0 ? -26 : 26), sy = cy + (top ? -HB / 2 : HB / 2), ex = x + NW / 2, ey = top ? y + NH : y, my = (sy + ey) / 2;
  return { d: `M${sx} ${sy} C ${sx} ${my}, ${ex} ${my}, ${ex} ${ey}`, sx, sy, ex, ey };
}

type Row = { id: string; name: string; ticker: string; hasSite: boolean; vercel?: { url: string }; token?: { chainId: number; address: string } };

export default function Dashboard() {
  const router = useRouter();
  const { conn, open } = useConnections();
  const { address, isConnected } = useAccount();
  const prices = usePrices();
  const [draft, setDraft] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [mk, setMk] = useState<Record<string, { priceNative: number; reserves: { native: number }; supply: number }>>({});

  useEffect(() => {
    api<Row[]>("/api/projects").then((r) => {
      setRows(r);
      r.filter((x) => x.token).forEach((x) => api(`/api/market?lite=1&projectId=${x.id}`).then((m) => setMk((s) => ({ ...s, [x.id]: m }))).catch(() => {}));
    }).catch(() => setRows([]));
  }, []);

  const state: Record<NodeK, { on: boolean; sub: string; logo?: string; text?: string }> = {
    ai: { on: !!conn?.ai, sub: conn?.ai ? `${conn.ai.model}` : "Not connected", logo: conn?.ai?.provider === "anthropic" || !conn?.ai ? LOGO.anthropic : undefined, text: "AI" },
    gh: { on: !!conn?.github, sub: conn?.github?.login ?? "Not connected", logo: LOGO.github },
    vc: { on: !!conn?.vercel, sub: conn?.vercel ? conn.vercel.team ?? conn.vercel.user : "Not connected", logo: LOGO.vercel },
    wl: { on: isConnected, sub: isConnected ? short(address) : "Not connected", logo: LOGO.metamask },
  };

  const start = async () => {
    const p = await api<{ id: string }>("/api/projects", { json: {} });
    router.push(`/studio?p=${p.id}${draft.trim() ? `&q=${encodeURIComponent(draft.trim())}` : ""}`);
  };

  const usd = (chainId: number) => (chainById(chainId)?.native === "BNB" ? prices.BNB : prices.ETH);

  return (
    <>
      <Nav />
      <main style={{ maxWidth: 1240, width: "100%", margin: "0 auto", padding: "28px 28px 72px", display: "flex", flexDirection: "column", gap: 16 }}>
        <section className="hero-grid">
          <div className="glass reveal" style={{ padding: 32, display: "flex", flexDirection: "column", gap: 22 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <h1 style={{ margin: 0, fontSize: 40, fontWeight: 600, letterSpacing: "-0.045em", lineHeight: 1.05 }}>From idea<br />to live token.</h1>
              <p style={{ margin: 0, fontSize: 15.5, color: "var(--ink2)", lineHeight: 1.55 }}>Your private studio for launching tokens. It runs on your own accounts: connect your AI model, GitHub, Vercel and a wallet once, and Launchpad does the rest.</p>
              <p style={{ margin: 0, fontSize: 14, color: "var(--mute)", lineHeight: 1.6 }}>Describe the website and token in a chat and watch it build. One click creates the repo, deploys it and attaches a domain. Then deploy the fixed launch contracts, test on testnet or go straight to mainnet, launch, and control every part of the liquidity.</p>
            </div>
            <div className="glass cmp">
              <label style={{ display: "flex" }}><span className="sr">Describe your token</span>
                <textarea rows={2} placeholder="Describe your token or website…" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); start(); } }} /></label>
              <div className="row">
                <button className="tag o" style={{ color: "var(--ink)", border: 0, cursor: "pointer", font: "inherit", fontSize: 12, minHeight: 26 }} onClick={() => open("ai")}><span className={conn?.ai ? "dot" : "dot off"} />{conn?.ai ? conn.ai.model : "Connect AI"}</button>
                <button className="b b-p b-sm" style={{ marginLeft: "auto" }} onClick={start}>Start<Icon n="arrow" s={14} /></button>
              </div>
            </div>
            <div className="facts">
              <div><span>Chains</span><b>Ethereum · Base · BNB · Arbitrum</b></div>
              <div><span>Liquidity</span><b>Add · Remove · Lock · Burn</b></div>
              <div><span>Keys</span><b>Encrypted on your server</b></div>
            </div>
          </div>
          <div className="glass reveal d1 hide-sm" style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
            <div className="panel-h"><h2>Connections</h2><span style={{ fontSize: 13, color: "var(--mute)" }}>Launchpad works through your own accounts</span></div>
            <div style={{ flex: 1, padding: 20, display: "flex", alignItems: "center" }}>
          <div aria-label="Connections" style={{ position: "relative", width: W, height: H, margin: "0 auto" }}>
            <svg aria-hidden="true" width={W} height={H} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
              {NODES.map(([k, , x, y]) => {
                const l = leg(x, y), on = state[k].on, ink = on ? "#f5f5f7" : "rgba(255,255,255,0.3)";
                return (<g key={k}><path className="leg" d={l.d} /><path className={on ? "leg-on" : "leg"} d={l.d} />
                  <circle cx={l.ex} cy={l.ey} r={3.5} fill="#0b0b0c" stroke={ink} strokeWidth={1.5} /><circle cx={l.sx} cy={l.sy} r={3} fill={ink} /></g>);
              })}
            </svg>
            <div className="hub" style={{ left: cx - HB / 2, top: cy - HB / 2, width: HB, height: HB, borderRadius: 34 }}>
              <svg aria-hidden="true" width={52} height={52} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeLinecap="round"><path d="M17.1 10.8A6.5 6.5 0 1 1 13.2 6.9" strokeWidth={2} /><circle cx="18.6" cy="5.4" r="2.1" fill="#fff" stroke="none" /></svg>
              <span style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>Launchpad</span>
            </div>
            {NODES.map(([k, name, x, y]) => (
              <div key={k} className="node glass" style={{ left: x, top: y, width: NW, height: NH, justifyContent: "space-between" }}>
                <div className="row">
                  <LogoTile src={state[k].logo} text={state[k].text} />
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}><span style={{ fontSize: 14, fontWeight: 600 }}>{name}</span><span style={{ fontSize: 12, color: "var(--mute)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{state[k].sub}</span></div>
                  <span style={{ marginLeft: "auto" }}><span className={state[k].on ? "dot" : "dot off"} /></span>
                </div>
                <button className={"b b-sm " + (state[k].on ? "b-s" : "b-p")} style={{ width: "100%", minHeight: 32 }} onClick={() => open(k)}>{state[k].on ? "Manage" : "Connect"}</button>
              </div>
            ))}
          </div>
            </div>
          </div>
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 20 }}>
          <h2 className="reveal" style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: "-0.015em" }}>How it works</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
            {[
              ["plug", "Connect", "Add your AI with an API key. Authorize GitHub and Vercel in a popup or with a token. Connect your dev wallet.", "/", "Connections above"],
              ["chat", "Design", "Chat with your AI about the website. Pick a direction, see it in a live preview, ask for changes.", "/studio", "Open Studio"],
              ["globe", "Ship", "Finish creates or reuses a repo, pushes the files, deploys on Vercel and attaches a domain you can buy here.", "/studio", "Ship a website"],
              ["launch", "Launch", "Deploy the fixed contracts once per chain, test on Sepolia or go to mainnet, then launch and add, remove, lock or burn any share of LP.", "/launch", "Launch a token"],
            ].map(([ic, t, b, h, c], i) => (
              <Link key={t} href={h} className={`glass lift howc reveal d${i + 1}`}>
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "var(--mute)" }}><span className="ico"><Icon n={ic} /></span><Icon n="arrow" /></span>
                <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: "-0.015em", marginTop: 6 }}>{t}</span>
                <span style={{ fontSize: 13.5, color: "var(--mute)", lineHeight: 1.55 }}>{b}</span>
                <span style={{ marginTop: "auto", fontSize: 13, fontWeight: 500 }}>{c}</span>
              </Link>
            ))}
          </div>
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 20 }}>
          <div className="row" style={{ alignItems: "baseline", gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: "-0.015em" }}>Your tokens</h2>
            <span style={{ fontSize: 14, color: "var(--mute)" }}>{rows ? `${rows.filter((r) => r.token).length} live · ${rows.filter((r) => !r.token).length} in progress` : ""}</span>
            <button className="b b-s b-sm" style={{ marginLeft: "auto" }} onClick={start}><Icon n="plus" s={14} />New token</button>
          </div>
          <div className="glass" style={{ padding: 0, overflowX: "auto" }}>
            <table className="t" style={{ minWidth: 860 }}>
              <thead><tr><th scope="col" style={{ width: "26%" }}>Token</th><th scope="col" style={{ width: "12%" }}>Chain</th><th scope="col" style={{ width: "14%", textAlign: "right" }}>Price</th><th scope="col" style={{ width: "14%", textAlign: "right" }}>Market cap</th><th scope="col" style={{ width: "14%", textAlign: "right" }}>Liquidity</th><th scope="col" style={{ width: "20%", textAlign: "right" }}>Status</th></tr></thead>
              <tbody>
                {rows === null && <tr><td colSpan={6}><div className="skel" style={{ height: 14, width: "40%" }} /></td></tr>}
                {rows?.length === 0 && <tr><td colSpan={6} style={{ color: "var(--mute)", textAlign: "center", padding: 28 }}>No tokens yet. Describe one above to start.</td></tr>}
                {rows?.map((r) => {
                  const m = mk[r.id], u = r.token ? usd(r.token.chainId) : null;
                  const price = m && u ? m.priceNative * u : null;
                  return (
                    <tr key={r.id}>
                      <th scope="row" style={{ textAlign: "left", fontWeight: 500 }}>
                        <Link href={r.token ? `/token?p=${r.id}` : `/studio?p=${r.id}`} className="plain row" style={{ gap: 12 }}>
                          <span className={"av" + (r.token ? "" : " l")}>{(r.name || "?").split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
                          <span style={{ display: "flex", flexDirection: "column" }}><span style={{ fontWeight: 600 }}>{r.name || "Untitled"}</span><span className="mono" style={{ fontSize: 12, color: "var(--mute)" }}>{r.ticker ? `$${r.ticker}` : "—"}</span></span>
                        </Link>
                      </th>
                      <td>{r.token ? <span className="tag">{chainById(r.token.chainId)?.short}</span> : <span style={{ color: "var(--faint)" }}>—</span>}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{price ? fmtPrice(price) : m ? fmtPrice(m.priceNative, "") : "—"}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{price && m ? fmtUsd(price * m.supply) : "—"}</td>
                      <td className="mono" style={{ textAlign: "right" }}>{m && u ? fmtUsd(m.reserves.native * 2 * u) : "—"}</td>
                      <td style={{ textAlign: "right" }}>
                        {r.token ? <span className="tag k"><span className="dot" />Live</span> : <span className="tag o">{r.vercel ? "Website live" : r.hasSite ? "Website draft" : "Idea"}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}
