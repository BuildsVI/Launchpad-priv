"use client";
import { useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";

export type Trade = { t: number; price: number; native: number; side: string };
type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };
const TF: [string, number][] = [["1m", 60], ["5m", 300], ["15m", 900], ["1h", 3600], ["4h", 14400], ["1D", 86400]];

function build(trades: Trade[], sec: number, start: { t: number; price: number }, now: number): Candle[] {
  const out: Candle[] = [];
  let last = start.price, i = 0;
  const sorted = [...trades].sort((a, b) => a.t - b.t);
  for (let b = Math.floor(start.t / sec) * sec; b <= now && out.length < 2000; b += sec) {
    const c: Candle = { t: b, o: last, h: last, l: last, c: last, v: 0 };
    while (i < sorted.length && sorted[i].t < b + sec) {
      const p = sorted[i].price;
      if (p > 0) { c.h = Math.max(c.h, p); c.l = Math.min(c.l, p); c.c = p; last = p; }
      c.v += sorted[i].native; i++;
    }
    out.push(c);
  }
  return out;
}

export function Chart({ trades, start, unit, fmt, title }: { trades: Trade[]; start: { t: number; price: number }; unit: number; fmt: (n: number) => string; title: string }) {
  const [tf, setTf] = useState(900);
  const [vis, setVis] = useState(80);
  const [end, setEnd] = useState(0);
  const [type, setType] = useState<"candle" | "line">("candle");
  const [showVol, setShowVol] = useState(true);
  const [full, setFull] = useState(false);
  const [hover, setHover] = useState<{ i: number; y: number } | null>(null);
  const drag = useRef<{ x: number; end: number } | null>(null);
  const now = Math.floor(Date.now() / 1000);

  const all = useMemo(() => build(trades, tf, start, now).map((c) => ({ ...c, o: c.o * unit, h: c.h * unit, l: c.l * unit, c: c.c * unit })), [trades, tf, start, now, unit]);
  const len = all.length;
  const n = Math.max(10, Math.min(Math.max(len, 10), vis));
  const e = Math.max(0, Math.min(Math.max(0, len - n), end));
  const view = all.slice(Math.max(0, len - e - n), len - e);
  const VB = full ? 560 : 400, plotB = VB - 40, volTop = plotB - (showVol ? 70 : 0), top = 26, ph = (showVol ? volTop - 10 : plotB) - top, W = 930;
  let hi = Math.max(...view.map((c) => c.h), 0), lo = Math.min(...view.map((c) => c.l), hi);
  if (hi === lo) { hi = hi * 1.05 || 1; lo = lo * 0.95; }
  const pad = (hi - lo) * 0.08; hi += pad; lo = Math.max(0, lo - pad);
  const y = (p: number) => top + ((hi - p) / (hi - lo)) * ph;
  const slot = W / n, cw = Math.max(1.2, slot * 0.62), vmax = Math.max(...view.map((c) => c.v), 1e-18);
  const last = all[len - 1];
  const hv = hover && view[hover.i];
  const sh = hv || last;
  const pts = view.map((c, i) => `${(i * slot + slot / 2).toFixed(1)} ${y(c.c).toFixed(1)}`);
  const fmtT = (t: number) => { const d = new Date(t * 1000); return tf >= 86400 ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const toVB = (ev: React.MouseEvent<SVGSVGElement>) => { const r = ev.currentTarget.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * 1000, y: ((ev.clientY - r.top) / r.height) * VB }; };
  const zoom = (f: number) => setVis(Math.max(10, Math.min(Math.max(len, 10), Math.round(n * f))));

  return (
    <section className={"glass chartbox" + (full ? " full" : "")} style={{ padding: "12px 14px 10px", display: "flex", flexDirection: "column", gap: 6 }}>
      <div className="row" style={{ gap: 4, flexWrap: "wrap" }}>
        <span style={{ fontSize: 14, fontWeight: 600, margin: "0 8px 0 4px" }}>{title}</span>
        {TF.map(([l, s]) => <button key={l} className={"tb" + (tf === s ? " on" : "")} onClick={() => { setTf(s); setEnd(0); }}>{l}</button>)}
        <span style={{ width: 1, height: 18, background: "var(--line2)", margin: "0 6px" }} />
        <button className={"tb" + (type === "candle" ? " on" : "")} onClick={() => setType("candle")}>Candles</button>
        <button className={"tb" + (type === "line" ? " on" : "")} onClick={() => setType("line")}>Line</button>
        <button className={"tb" + (showVol ? " on" : "")} onClick={() => setShowVol(!showVol)}>Volume</button>
        <div className="row" style={{ marginLeft: "auto", gap: 2 }}>
          <button className="tb" aria-label="Zoom out" onClick={() => zoom(1.33)}><svg aria-hidden="true" width={15} height={15} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"><circle cx="7" cy="7" r="4.5" /><path d="M5 7h4M10.5 10.5L14 14" /></svg></button>
          <button className="tb" aria-label="Zoom in" onClick={() => zoom(0.75)}><svg aria-hidden="true" width={15} height={15} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round"><circle cx="7" cy="7" r="4.5" /><path d="M5 7h4M7 5v4M10.5 10.5L14 14" /></svg></button>
          <button className="tb" onClick={() => { setVis(80); setEnd(0); }}>Reset</button>
          <button className="tb" aria-label={full ? "Exit full screen" : "Full screen"} onClick={() => setFull(!full)}><svg aria-hidden="true" width={15} height={15} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round"><path d={full ? "M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" : "M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"} /></svg></button>
        </div>
      </div>
      <div style={{ position: "relative" }}>
        <div className="mono" style={{ position: "absolute", left: 6, top: 4, fontSize: 12, color: "var(--mute)", pointerEvents: "none" }}>
          {sh ? `${hv ? "" : "Live  "}O ${fmt(sh.o)}  H ${fmt(sh.h)}  L ${fmt(sh.l)}  C ${fmt(sh.c)}  ${sh.c >= sh.o ? "+" : ""}${sh.o ? ((sh.c / sh.o - 1) * 100).toFixed(2) : "0.00"}%` : "No trades yet"}
        </div>
        <svg className={"cv" + (drag.current ? " drag" : "")} role="img" aria-label="Price chart. Drag to pan, scroll to zoom." viewBox={`0 0 1000 ${VB}`} style={{ width: "100%", height: "auto", display: "block" }}
          onMouseMove={(ev) => { const p = toVB(ev); if (drag.current) { setEnd(Math.max(0, Math.min(len - n, drag.current.end + Math.round((p.x - drag.current.x) / slot)))); setHover(null); return; } setHover(p.x <= W ? { i: Math.floor(p.x / slot), y: Math.max(top, Math.min(top + ph, p.y)) } : null); }}
          onMouseDown={(ev) => { drag.current = { x: toVB(ev).x, end: e }; }} onMouseUp={() => { drag.current = null; }} onMouseLeave={() => { drag.current = null; setHover(null); }}
          onWheel={(ev) => zoom(ev.deltaY > 0 ? 1.12 : 0.89)} onDoubleClick={() => { setVis(80); setEnd(0); }}>
          {[0, 1, 2, 3, 4].map((j) => { const p = hi - ((hi - lo) * (j + 0.5)) / 5, yy = y(p); return <g key={j}><line x1={0} x2={W} y1={yy} y2={yy} stroke="rgba(255,255,255,0.06)" vectorEffect="non-scaling-stroke" /><text x={940} y={yy + 4} fontSize={11} fill="rgba(245,245,247,0.55)" fontFamily="Geist Mono, monospace">{fmt(p)}</text></g>; })}
          {[0, 1, 2, 3, 4, 5].map((j) => { const i = Math.round(((n - 1) * (j + 0.5)) / 6); const c = view[i]; return c ? <text key={j} x={i * slot + slot / 2} y={VB - 14} textAnchor="middle" fontSize={11} fill="rgba(245,245,247,0.55)" fontFamily="Geist Mono, monospace">{fmtT(c.t)}</text> : null; })}
          {showVol && view.map((c, i) => { const vh = (c.v / vmax) * 60; return <rect key={"v" + i} x={i * slot + (slot - cw) / 2} y={plotB - vh} width={cw} height={vh} fill="rgba(255,255,255,0.08)" />; })}
          {type === "candle" ? view.map((c, i) => { const x = i * slot + (slot - cw) / 2; return <g key={i}><line x1={x + cw / 2} x2={x + cw / 2} y1={y(c.h)} y2={y(c.l)} stroke="#f5f5f7" strokeWidth={1} vectorEffect="non-scaling-stroke" /><rect x={x} y={y(Math.max(c.o, c.c))} width={cw} height={Math.max(1, Math.abs(y(c.o) - y(c.c)))} fill={c.c >= c.o ? "#0b0b0c" : "#f5f5f7"} stroke="#f5f5f7" strokeWidth={1} vectorEffect="non-scaling-stroke" /></g>; })
            : pts.length > 1 && <><path d={`M${pts.join(" L")} L${((n - 1) * slot + slot / 2).toFixed(1)} ${showVol ? volTop - 10 : plotB} L${(slot / 2).toFixed(1)} ${showVol ? volTop - 10 : plotB} Z`} fill="rgba(255,255,255,0.05)" /><path d={`M${pts.join(" L")}`} fill="none" stroke="#f5f5f7" strokeWidth={1.6} vectorEffect="non-scaling-stroke" /></>}
          {last && <><line x1={0} x2={W} y1={y(last.c)} y2={y(last.c)} stroke="#f5f5f7" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" /><rect x={932} y={y(last.c) - 11} width={66} height={22} rx={6} fill="#f5f5f7" /><text x={965} y={y(last.c) + 4} textAnchor="middle" fontSize={11} fill="#0b0b0c" fontFamily="Geist Mono, monospace">{fmt(last.c)}</text></>}
          {hv && hover && <>
            <line x1={hover.i * slot + slot / 2} x2={hover.i * slot + slot / 2} y1={0} y2={plotB} stroke="#f5f5f7" strokeDasharray="3 3" opacity={0.5} vectorEffect="non-scaling-stroke" />
            <line x1={0} x2={W} y1={hover.y} y2={hover.y} stroke="#f5f5f7" strokeDasharray="3 3" opacity={0.5} vectorEffect="non-scaling-stroke" />
            <rect x={932} y={hover.y - 11} width={66} height={22} rx={6} fill="#0b0b0c" stroke="#f5f5f7" />
            <text x={965} y={hover.y + 4} textAnchor="middle" fontSize={11} fill="#f5f5f7" fontFamily="Geist Mono, monospace">{fmt(hi - ((hover.y - top) / ph) * (hi - lo))}</text>
            <rect x={Math.max(0, Math.min(834, hover.i * slot + slot / 2 - 48))} y={VB - 28} width={96} height={20} rx={5} fill="#f5f5f7" />
            <text x={hover.i * slot + slot / 2} y={VB - 14} textAnchor="middle" fontSize={11} fill="#0b0b0c" fontFamily="Geist Mono, monospace">{fmtT(hv.t)}</text>
          </>}
        </svg>
      </div>
      <div className="row" style={{ fontSize: 12, color: "var(--mute)", padding: "0 4px" }}>
        <span>{n} candles</span>
        <input type="range" min={10} max={Math.max(len, 10)} value={n} onChange={(ev) => setVis(+ev.target.value)} aria-label="Zoom" style={{ width: 160, marginLeft: "auto" }} />
        <span className="hide-sm">Drag to pan · scroll to zoom · double-click to reset</span>
      </div>
    </section>
  );
}
