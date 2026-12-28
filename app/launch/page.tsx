"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { isAddress, parseEther, parseUnits, zeroAddress } from "viem";
import { useAccount, useBalance } from "wagmi";
import { Nav } from "@/components/Nav";
import { Icon } from "@/components/Icon";
import { useConnections } from "@/components/Connections";
import { api, fmtNum, fmtPrice, fmtUsd, short } from "@/lib/api";
import { CHAINS, chainByKey, platformKey } from "@/lib/chains";
import { launchFactory } from "@/lib/contracts.generated";
import { usePrices } from "@/lib/usePrices";
import { useTx } from "@/lib/useTx";
import type { PlatformContracts, Project } from "@/lib/types";

export default function LaunchPage() { return <Suspense><Launch /></Suspense>; }

type Alloc = { label: string; addr: string; pct: string };
const DURS: [string, string, number][] = [["1m", "1 month", 30], ["3m", "3 months", 91], ["6m", "6 months", 182], ["1y", "1 year", 365]];

function Toggle({ on, set, title, sub, children }: { on: boolean; set: (v: boolean) => void; title: string; sub: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "16px 0", borderTop: "1px solid var(--line)" }}>
      <label className="row" style={{ cursor: "pointer", gap: 12 }}><span style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}><span style={{ fontSize: 14, fontWeight: 600 }}>{title}</span><span style={{ fontSize: 12.5, color: "var(--mute)" }}>{sub}</span></span><input type="checkbox" className="tog" checked={on} onChange={(e) => set(e.target.checked)} /></label>
      {on && <div className="fade" style={{ display: "flex", flexDirection: "column", gap: 10 }}>{children}</div>}
    </div>
  );
}

function Pct({ v, set, label, min = 1, max = 100 }: { v: number; set: (n: number) => void; label: string; min?: number; max?: number }) {
  return <div className="row" style={{ gap: 12 }}><span style={{ fontSize: 13, color: "var(--mute)", width: 74 }}>{label}</span><input type="range" min={min} max={max} value={v} onChange={(e) => set(+e.target.value)} aria-label={label} /><span className="mono" style={{ fontSize: 14, width: 52, textAlign: "right" }}>{v}%</span></div>;
}

function Launch() {
  const q = useSearchParams();
  const router = useRouter();
  const { address, isConnected } = useAccount();
  const { open } = useConnections();
  const prices = usePrices();
  const { send } = useTx();

  const [projects, setProjects] = useState<Project[]>([]);
  const [pid, setPid] = useState(q.get("p") ?? "");
  const [name, setName] = useState("");
  const [ticker, setTicker] = useState("");
  const [image, setImage] = useState("");
  const [chainKey, setChainKey] = useState(q.get("chain") ?? "base");
  const [dexKey, setDexKey] = useState("");
  const [supply, setSupply] = useState(1e9);
  const [allocs, setAllocs] = useState<Alloc[]>([]);
  const [amt, setAmt] = useState("0.5");
  const [lockOn, setLockOn] = useState(false), [lockPct, setLockPct] = useState(50), [dur, setDur] = useState("6m"), [lockDate, setLockDate] = useState("");
  const [burnOn, setBurnOn] = useState(false), [burnPct, setBurnPct] = useState(25);
  const [maxOn, setMaxOn] = useState(false), [maxPct, setMaxPct] = useState(2);
  const [taxOn, setTaxOn] = useState(false), [buyTax, setBuyTax] = useState("0"), [sellTax, setSellTax] = useState("0"), [feeWallet, setFeeWallet] = useState("");
  const [platform, setPlatform] = useState<PlatformContracts>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    api<Project[]>("/api/projects").then((ps) => { setProjects(ps); const p = ps.find((x) => x.id === pid) ?? ps.find((x) => !x.token); if (p) { setPid(p.id); } }).catch(() => {});
    api<PlatformContracts>("/api/platform").then(setPlatform).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pid) return;
    api<Project>(`/api/projects/${pid}`).then((p) => { setName(p.name); setTicker(p.ticker); setImage(p.image ?? ""); }).catch(() => {});
  }, [pid]);
  useEffect(() => { if (address && !allocs.length) setAllocs([{ label: "dev", addr: address, pct: "5" }]); if (address && !feeWallet) setFeeWallet(address); }, [address]); // eslint-disable-line react-hooks/exhaustive-deps

  const chain = chainByKey(chainKey) ?? CHAINS[1];
  const dex = chain.dexes.find((d) => d.key === dexKey) ?? chain.dexes[0];
  const plat = platform[platformKey(chain.id, dex.router)];
  const { data: bal } = useBalance({ address, chainId: chain.id });
  const usd = chain.native === "BNB" ? prices.BNB : prices.ETH;

  const used = allocs.reduce((a, x) => a + (parseFloat(x.pct) || 0), 0);
  const poolPct = 100 - used;
  const amount = parseFloat(amt) || 0;
  const poolTok = (supply * poolPct) / 100;
  const priceNative = poolTok > 0 && amount > 0 ? amount / poolTok : 0;
  const impact = amount > 0 && usd ? (Math.pow((amount + 100 / usd) / amount, 2) - 1) * 100 : null;
  const unlockAt = useMemo(() => {
    if (lockDate) return Math.floor(new Date(lockDate + "T00:00:00").getTime() / 1000);
    return Math.floor(Date.now() / 1000) + (DURS.find((d) => d[0] === dur)?.[2] ?? 182) * 86400;
  }, [lockDate, dur]);

  const problems: string[] = [];
  if (!name.trim() || !ticker.trim()) problems.push("Name and ticker");
  if (poolPct <= 0) problems.push("Wallet allocations must leave something for the pool");
  if (allocs.some((a) => !isAddress(a.addr) || !(parseFloat(a.pct) > 0))) problems.push("Each wallet needs an address and a share");
  if (!(amount > 0)) problems.push("Initial liquidity");
  if (lockOn && burnOn && lockPct + burnPct > 100) problems.push("Lock + burn cannot exceed 100%");
  if (lockOn && unlockAt <= Date.now() / 1000 + 60) problems.push("Unlock date must be in the future");
  if (taxOn && (+buyTax > 5 || +sellTax > 5 || +buyTax < 0 || +sellTax < 0)) problems.push("Taxes are capped at 5%");
  if (taxOn && !isAddress(feeWallet)) problems.push("Fee wallet");
  if (!plat) problems.push(`Deploy the contracts on ${chain.name} first`);

  const onImage = (f?: File) => {
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const s = Math.min(img.width, img.height), ctx = c.getContext("2d")!;
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
      setImage(c.toDataURL("image/png"));
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(f);
  };

  const launch = async () => {
    if (!isConnected) { open("wl"); return; }
    if (problems.length) { setErr(problems[0]); return; }
    setBusy(true); setErr("");
    try {
      let projectId = pid;
      if (!projectId) projectId = (await api<Project>("/api/projects", { json: { name, ticker } })).id;
      await api(`/api/projects/${projectId}`, { method: "PUT", json: { name, ticker, image } });
      const sup = parseUnits(String(supply), 18);
      const params = {
        name: name.trim(), symbol: ticker.trim(), supply: sup,
        allocations: allocs.map((a) => ({ to: a.addr as `0x${string}`, amount: (sup * BigInt(Math.round(parseFloat(a.pct) * 100))) / 10_000n })),
        feeWallet: (taxOn ? feeWallet : zeroAddress) as `0x${string}`,
        buyTaxBps: taxOn ? Math.round(+buyTax * 100) : 0, sellTaxBps: taxOn ? Math.round(+sellTax * 100) : 0,
        maxWalletBps: maxOn ? Math.round(maxPct * 100) : 0,
        lockBps: lockOn ? lockPct * 100 : 0, unlockAt: BigInt(lockOn ? unlockAt : 0), burnBps: burnOn ? burnPct * 100 : 0,
      };
      const r = await send(chain.id, `Launch $${ticker} · ${amt} ${chain.native}`, (w) => w.writeContract({ address: plat!.factory, abi: launchFactory.abi, functionName: "launch", args: [params], value: parseEther(amt), account: w.account!, chain: w.chain }));
      await api("/api/tokens", { json: { projectId, chainId: chain.id, txHash: r.transactionHash } });
      router.push(`/token?p=${projectId}`);
    } catch (e) { setErr(e instanceof Error ? (e as any).shortMessage ?? e.message.split("\n")[0] : String(e)); } finally { setBusy(false); }
  };

  const initials = (name || "?").split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase();
  const plan = [lockOn && `${lockPct}% locked until ${new Date(unlockAt * 1000).toLocaleDateString()}`, burnOn && `${burnPct}% burned`].filter(Boolean).join(" · ") || "All in your wallet, unlocked";

  return (
    <>
      <Nav />
      <main style={{ maxWidth: 1240, width: "100%", margin: "0 auto", padding: "28px 28px 72px", display: "flex", flexDirection: "column", gap: 24 }}>
        <div className="reveal"><span className="eyebrow">Every setting is yours</span><h1 style={{ margin: "8px 0 0", fontSize: 28, fontWeight: 600, letterSpacing: "-0.045em" }}>Launch token</h1></div>
        <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div style={{ flex: "999 1 560px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
            <section className="glass" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 18 }}>
              <div className="card-h"><span className="tag k">1</span><h2>Token</h2>
                <select className="in" aria-label="Website project" style={{ marginLeft: "auto", width: 220, minHeight: 34 }} value={pid} onChange={(e) => setPid(e.target.value)}>
                  <option value="">No website project</option>{projects.filter((p) => !p.token).map((p) => <option key={p.id} value={p.id}>{p.name || "Untitled"} {p.ticker && `($${p.ticker})`}</option>)}
                </select></div>
              <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
                <label className="drop" style={{ width: 96, height: 96, flexShrink: 0, flexDirection: "column", gap: 6, color: "var(--mute)", overflow: "hidden" }}>
                  <input type="file" accept="image/*" className="sr" onChange={(e) => onImage(e.target.files?.[0])} />
                  {image ? <img src={image} alt="Token" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <><Icon n="image" s={22} /><span style={{ fontSize: 12 }}>Upload</span></>}
                </label>
                <div style={{ flex: 1, display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
                  <label><span className="lbl">Name</span><input className="in" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
                  <label><span className="lbl">Ticker</span><input className="in mono" value={ticker} onChange={(e) => setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} /></label>
                </div>
              </div>
            </section>

            <section className="glass" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 18 }}>
              <div className="card-h"><span className="tag k">2</span><h2>Chain and pool</h2></div>
              <div><span className="lbl">Chain</span><div className="seg" style={{ display: "flex", flexWrap: "wrap" }}>
                {CHAINS.map((c) => <button key={c.key} className={chainKey === c.key ? "on" : ""} style={{ flex: 1 }} onClick={() => { setChainKey(c.key); setDexKey(""); }}>{c.short}</button>)}
              </div></div>
              <div className="grid2">
                <label><span className="lbl">DEX</span><select className="in" value={dex.key} onChange={(e) => setDexKey(e.target.value)}>{chain.dexes.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}</select></label>
                <label><span className="lbl">Pair with</span><select className="in" disabled><option>{chain.native === "BNB" ? "WBNB" : "WETH"}</option></select></label>
              </div>
              {!plat && <div className="note">Contracts are not deployed on {chain.name} · {dex.name} yet. <Link href="/contracts">Deploy them</Link> (once per chain).</div>}
            </section>

            <section className="glass" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="card-h"><span className="tag k">3</span><h2>Supply and distribution</h2></div>
              <div className="row" style={{ flexWrap: "wrap", alignItems: "flex-end" }}>
                <label style={{ flex: "1 1 220px" }}><span className="lbl">Total supply</span><input className="in mono" value={supply.toLocaleString("en-US")} onChange={(e) => { const n = parseFloat(e.target.value.replace(/[^0-9.]/g, "")); if (n > 0 && n <= 1e15) setSupply(n); }} /></label>
                {[[1e8, "100M"], [1e9, "1B"], [1e10, "10B"], [1e12, "1T"]].map(([n, l]) => <button key={l} className={"chip" + (supply === n ? " on" : "")} onClick={() => setSupply(n as number)}>{l}</button>)}
              </div>
              {allocs.map((a, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "120px minmax(0,1fr) 90px 36px", gap: 8, alignItems: "center" }}>
                  <input className="in" aria-label="Label" value={a.label} onChange={(e) => setAllocs(allocs.map((x, j) => j === i ? { ...x, label: e.target.value } : x))} />
                  <input className="in mono" aria-label="Wallet" style={{ fontSize: 13 }} placeholder="0x…" value={a.addr} onChange={(e) => setAllocs(allocs.map((x, j) => j === i ? { ...x, addr: e.target.value.trim() } : x))} />
                  <div style={{ position: "relative" }}><input className="in mono" aria-label="Percent" style={{ paddingRight: 28, textAlign: "right" }} value={a.pct} onChange={(e) => setAllocs(allocs.map((x, j) => j === i ? { ...x, pct: e.target.value.replace(/[^0-9.]/g, "") } : x))} /><span className="unit">%</span></div>
                  <button className="b b-g ib" aria-label="Remove wallet" onClick={() => setAllocs(allocs.filter((_, j) => j !== i))}><Icon n="x" s={14} /></button>
                </div>
              ))}
              <button className="b b-g b-sm" style={{ alignSelf: "flex-start", marginLeft: -10 }} onClick={() => setAllocs([...allocs, { label: `wallet ${allocs.length + 1}`, addr: "", pct: "1" }])}><Icon n="plus" s={14} />Add wallet</button>
              <div style={{ display: "flex", height: 10, borderRadius: 99, overflow: "hidden", gap: 2, background: "var(--soft2)" }}>
                <i style={{ display: "block", width: `${Math.max(0, poolPct)}%`, background: "#f5f5f7", transition: "width .4s ease" }} />
                {allocs.map((a, i) => <i key={i} style={{ display: "block", width: `${parseFloat(a.pct) || 0}%`, background: ["#8e8e93", "#c7c7cc", "#aeaeb2", "#d8d8dc"][i % 4] }} />)}
              </div>
              <span className="note">{poolPct > 0 ? `${+poolPct.toFixed(2)}% to the pool (${fmtNum(poolTok)}) · ${+used.toFixed(2)}% to wallets` : "Wallets take everything. Lower them."}</span>
            </section>

            <section className="glass" style={{ padding: 22, display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="card-h"><span className="tag k">4</span><h2>Initial liquidity</h2><span style={{ marginLeft: "auto", fontSize: 13, color: "var(--mute)" }}>{bal ? `Balance ${(+bal.formatted).toFixed(4)} ${chain.native}` : ""}</span></div>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <div style={{ position: "relative", flex: "1 1 200px" }}><input className="in mono" style={{ fontSize: 18, minHeight: 52, paddingRight: 60 }} aria-label="Liquidity amount" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} /><span className="unit">{chain.native}</span></div>
                {(chain.native === "BNB" ? ["0.5", "1", "2.5", "5"] : chain.testnet ? ["0.001", "0.01", "0.05", "0.1"] : ["0.1", "0.25", "0.5", "1"]).map((n) => <button key={n} className={"chip mono" + (amt === n ? " on" : "")} onClick={() => setAmt(n)}>{n}</button>)}
                {bal && <button className="chip" onClick={() => setAmt(Math.max(0, +bal.formatted - (chain.native === "BNB" ? 0.01 : 0.003)).toFixed(4))}>Max</button>}
              </div>
            </section>

            <section className="glass" style={{ padding: "8px 22px 6px" }}>
              <div className="card-h" style={{ padding: "14px 0" }}><span className="tag k">5</span><h2>At launch</h2></div>
              <Toggle on={lockOn} set={setLockOn} title="Lock part of the LP" sub="Any share, any duration">
                <Pct v={lockPct} set={setLockPct} label="Share" />
                <div className="row" style={{ flexWrap: "wrap", gap: 6 }}><span style={{ fontSize: 13, color: "var(--mute)", width: 74 }}>For</span>
                  {DURS.map(([k, l]) => <button key={k} className={"chip" + (dur === k && !lockDate ? " on" : "")} onClick={() => { setDur(k); setLockDate(""); }}>{l}</button>)}
                  <input className="in" type="date" style={{ width: 170, minHeight: 34, borderRadius: 999 }} value={lockDate} onChange={(e) => setLockDate(e.target.value)} aria-label="Custom unlock date" /></div>
              </Toggle>
              <Toggle on={burnOn} set={setBurnOn} title="Burn part of the LP" sub="Permanent. Sent to 0x…dEaD"><Pct v={burnPct} set={setBurnPct} label="Share" /></Toggle>
              <Toggle on={maxOn} set={setMaxOn} title="Max wallet" sub="Cap how much one wallet can buy. You can lift it later"><Pct v={maxPct} set={setMaxPct} label="Of supply" max={20} /></Toggle>
              <Toggle on={taxOn} set={setTaxOn} title="Buy and sell tax" sub="Paid in tokens to your fee wallet. Max 5%, can only go down later">
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 2fr", gap: 10 }}>
                  <label><span className="lbl">Buy</span><div style={{ position: "relative" }}><input className="in mono" value={buyTax} onChange={(e) => setBuyTax(e.target.value.replace(/[^0-9.]/g, ""))} /><span className="unit">%</span></div></label>
                  <label><span className="lbl">Sell</span><div style={{ position: "relative" }}><input className="in mono" value={sellTax} onChange={(e) => setSellTax(e.target.value.replace(/[^0-9.]/g, ""))} /><span className="unit">%</span></div></label>
                  <label><span className="lbl">Fee wallet</span><input className="in mono" style={{ fontSize: 13 }} value={feeWallet} onChange={(e) => setFeeWallet(e.target.value.trim())} /></label>
                </div>
              </Toggle>
            </section>
          </div>

          <aside className="glass" style={{ flex: "1 1 340px", padding: 22, display: "flex", flexDirection: "column", gap: 18, position: "sticky", top: 96 }}>
            <div className="row" style={{ gap: 14 }}>
              {image ? <img src={image} alt="" style={{ width: 52, height: 52, borderRadius: 15, objectFit: "cover" }} /> : <span className="av" style={{ width: 52, height: 52, borderRadius: 15, fontSize: 17 }}>{initials}</span>}
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}><span style={{ fontSize: 19, fontWeight: 600, letterSpacing: "-0.02em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name || "Token name"}</span><span className="mono" style={{ fontSize: 12.5, color: "var(--mute)" }}>${ticker || "TICKER"} · {chain.short} · {dex.name}</span></div>
            </div>
            <div>
              <div className="sum-row"><span style={{ color: "var(--mute)" }}>Start price</span><span className="mono">{usd ? fmtPrice(priceNative * usd) : fmtPrice(priceNative, "")}</span></div>
              <div className="sum-row"><span style={{ color: "var(--mute)" }}>Start market cap</span><span className="mono">{usd ? fmtUsd(priceNative * supply * usd) : "—"}</span></div>
              <div className="sum-row"><span style={{ color: "var(--mute)" }}>Pool</span><span className="mono">{amount} {chain.native} + {fmtNum(poolTok)}</span></div>
              <div className="sum-row"><span style={{ color: "var(--mute)" }}>$100 buy moves price</span><span className="mono">{impact != null ? `+${impact.toFixed(1)}%` : "—"}</span></div>
              <div className="sum-row"><span style={{ color: "var(--mute)" }}>LP at launch</span><span style={{ fontSize: 13, textAlign: "right" }}>{plan}</span></div>
            </div>
            {isConnected ? <div className="row" style={{ padding: "12px 14px", borderRadius: 14, background: "rgba(255,255,255,.05)", boxShadow: "inset 0 0 0 1px var(--line)" }}><span className="dot" /><span className="mono" style={{ fontSize: 13 }}>{short(address)}</span><span style={{ marginLeft: "auto", fontSize: 13, color: "var(--mute)" }}>{chain.short}</span></div>
              : <button className="b b-s b-lg" onClick={() => open("wl")}><Icon n="wallet" s={16} />Connect wallet</button>}
            {err && <div className="err" role="alert">{err}</div>}
            <button className="b b-p b-lg" style={{ minHeight: 56, fontSize: 16 }} disabled={busy} onClick={launch}>{busy && <span className="spin" />}{!isConnected ? "Connect wallet to launch" : busy ? "Launching…" : `Launch $${ticker || ""}`}</button>
            <span className="note" style={{ textAlign: "center" }}>{problems.length ? problems[0] : "One signature. Token, pool, lock and burn in a single transaction."}</span>
          </aside>
        </div>
      </main>
    </>
  );
}
