"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAccount, usePublicClient } from "wagmi";
import { formatUnits, parseEther, type Address } from "viem";
import { Nav } from "@/components/Nav";
import { Icon } from "@/components/Icon";
import { Chart, type Trade } from "@/components/Chart";
import { api, fmtNum, fmtPrice, fmtShort, fmtUsd, short } from "@/lib/api";
import { chainById, DEAD } from "@/lib/chains";
import { erc20Abi, pairAbi, routerAbi } from "@/lib/abis";
import { launchToken, lpLocker } from "@/lib/contracts.generated";
import { usePrices } from "@/lib/usePrices";
import { useTx } from "@/lib/useTx";
import type { Project } from "@/lib/types";

export default function TokenPage() { return <Suspense><TokenView /></Suspense>; }

type Market = {
  chainId: number; priceNative: number; reserves: { token: number; native: number }; supply: number; holders: number; partial: boolean;
  lp: { total: string; dead: string; owner: string; locker: Address; locks: { id: string; owner: string; amount: string; unlockAt: number; withdrawn: boolean }[] };
  trades: (Trade & { tokens: number; to: string; tx: string })[];
};
const DUR: [string, number][] = [["7 days", 7], ["1 month", 30], ["6 months", 182], ["1 year", 365], ["2 years", 730]];

function TokenView() {
  const q = useSearchParams();
  const id = q.get("p") ?? "";
  const { address } = useAccount();
  const prices = usePrices();
  const { send } = useTx();
  const [p, setP] = useState<Project | null>(null);
  const [m, setM] = useState<Market | null>(null);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"add" | "remove" | "lock" | "burn">("lock");
  const [pct, setPct] = useState(50);
  const [days, setDays] = useState(182);
  const [date, setDate] = useState("");
  const [addAmt, setAddAmt] = useState("0.1");
  const [arm, setArm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<{ owner: string; buy: number; sell: number; maxWallet: bigint } | null>(null);
  const [copied, setCopied] = useState(false);

  const t = p?.token;
  const c = t ? chainById(t.chainId) : undefined;
  const pub = usePublicClient({ chainId: t?.chainId });

  const load = useCallback(async () => {
    try { setM(await api<Market>(`/api/market?projectId=${id}`)); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  }, [id]);
  useEffect(() => { api<Project>(`/api/projects/${id}`).then(setP).catch((e) => setErr(e.message)); load(); const iv = setInterval(load, 20_000); return () => clearInterval(iv); }, [id, load]);
  useEffect(() => {
    if (!t || !pub) return;
    Promise.all(["owner", "buyTaxBps", "sellTaxBps", "maxWallet"].map((f) => pub.readContract({ address: t.address, abi: launchToken.abi, functionName: f as any }))).then(([o, b, s, mw]) => setSettings({ owner: o as string, buy: Number(b), sell: Number(s), maxWallet: mw as bigint })).catch(() => {});
  }, [t, pub]);

  if (!id) return <><Nav /><div className="note" style={{ padding: 40, textAlign: "center" }}>Pick a token from the <Link href="/">dashboard</Link>.</div></>;
  if (!p || !t || !c) return <><Nav /><div className="note" style={{ padding: 40, textAlign: "center" }}>{err || "Loading…"}</div></>;

  const usd = c.native === "BNB" ? prices.BNB : prices.ETH;
  const unit = usd ?? 1, cur = usd ? "$" : "";
  const price = m ? m.priceNative * unit : null;
  const total = m ? BigInt(m.lp.total) : 0n, free = m ? BigInt(m.lp.owner) : 0n, dead = m ? BigInt(m.lp.dead) : 0n;
  const lockedActive = m ? m.lp.locks.filter((l) => !l.withdrawn).reduce((a, l) => a + BigInt(l.amount), 0n) : 0n;
  const share = (x: bigint) => (total > 0n ? Number((x * 10000n) / total) / 100 : 0);
  const amount = (free * BigInt(pct)) / 100n;
  const amountVal = m && total > 0n ? (Number(amount) / Number(total)) * m.reserves.native * 2 * unit : 0;
  const isOwner = address && address.toLowerCase() === t.owner.toLowerCase();
  const vol24 = m ? m.trades.filter((x) => x.t > Date.now() / 1000 - 86400).reduce((a, x) => a + x.native, 0) : 0;
  const unlockAt = date ? Math.floor(new Date(date + "T00:00:00").getTime() / 1000) : Math.floor(Date.now() / 1000) + days * 86400;
  const deadline = () => BigInt(Math.floor(Date.now() / 1000) + 1200);

  const approveIfNeeded = async (token: Address, spender: Address, need: bigint, label: string) => {
    const allowance = (await pub!.readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [address!, spender] })) as bigint;
    if (allowance < need) await send(t.chainId, label, (w) => w.writeContract({ address: token, abi: erc20Abi, functionName: "approve", args: [spender, need], account: w.account!, chain: w.chain }));
  };

  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(""); try { await fn(); await load(); } catch (e) { setErr(e instanceof Error ? (e as any).shortMessage ?? e.message.split("\n")[0] : String(e)); } finally { setBusy(false); setArm(false); } };

  const act = () => {
    if ((tab === "remove" || tab === "burn") && !arm) { setArm(true); setTimeout(() => setArm(false), 4000); return; }
    run(async () => {
      if (tab === "remove") {
        const r = m!.reserves, frac = Number(amount) / Number(total);
        await approveIfNeeded(t.pair, t.router, amount, "Approve LP for the router");
        await send(t.chainId, `Remove ${pct}% of your LP`, (w) => w.writeContract({ address: t.router, abi: routerAbi, functionName: "removeLiquidityETHSupportingFeeOnTransferTokens", args: [t.address, amount, 0n, parseEther(((r.native * frac) * 0.97).toFixed(18)), address!, deadline()], account: w.account!, chain: w.chain }));
      } else if (tab === "lock") {
        await approveIfNeeded(t.pair, m!.lp.locker, amount, "Approve LP for the locker");
        await send(t.chainId, `Lock ${pct}% of your LP`, (w) => w.writeContract({ address: m!.lp.locker, abi: lpLocker.abi, functionName: "lock", args: [t.pair, amount, BigInt(unlockAt), address!], account: w.account!, chain: w.chain }));
      } else if (tab === "burn") {
        await send(t.chainId, `Burn ${pct}% of your LP`, (w) => w.writeContract({ address: t.pair, abi: pairAbi, functionName: "transfer", args: [DEAD, amount], account: w.account!, chain: w.chain }));
      } else {
        const nat = parseFloat(addAmt);
        const tokens = BigInt(Math.floor((nat / m!.priceNative) * 1e6)) * 10n ** 12n;
        const bal = (await pub!.readContract({ address: t.address, abi: erc20Abi, functionName: "balanceOf", args: [address!] })) as bigint;
        if (bal < tokens) throw new Error(`You need ${fmtNum(Number(formatUnits(tokens, 18)))} ${p.ticker} in this wallet to pair with ${nat} ${c.native}`);
        await approveIfNeeded(t.address, t.router, tokens, `Approve ${p.ticker} for the router`);
        await send(t.chainId, `Add ${nat} ${c.native} liquidity`, (w) => w.writeContract({ address: t.router, abi: routerAbi, functionName: "addLiquidityETH", args: [t.address, tokens, (tokens * 97n) / 100n, (parseEther(addAmt) * 97n) / 100n, address!, deadline()], value: parseEther(addAmt), account: w.account!, chain: w.chain }));
      }
    });
  };

  const withdraw = (lockId: string) => run(async () => { await send(t.chainId, "Withdraw unlocked LP", (w) => w.writeContract({ address: m!.lp.locker, abi: lpLocker.abi, functionName: "withdraw", args: [BigInt(lockId)], account: w.account!, chain: w.chain })); });
  const tokenCall = (fn: "removeLimits" | "renounceOwnership" | "lowerTaxes", label: string, args: readonly unknown[] = []) => run(async () => {
    await send(t.chainId, label, (w) => w.writeContract({ address: t.address, abi: launchToken.abi, functionName: fn as any, args: args as any, account: w.account!, chain: w.chain }));
    setSettings(null);
  });

  const kpis: [string, string, string][] = [
    ["Price", price ? fmtPrice(price, cur) : "—", m && t.startPrice ? `${m.priceNative >= t.startPrice ? "+" : ""}${((m.priceNative / t.startPrice - 1) * 100).toFixed(0)}% since launch` : ""],
    ["Market cap", price && m ? (usd ? fmtUsd(price * m.supply) : fmtNum(price * m.supply) + " " + c.native) : "—", `${fmtNum(m?.supply ?? 0)} supply`],
    ["Liquidity", m ? (usd ? fmtUsd(m.reserves.native * 2 * unit) : `${(m.reserves.native * 2).toFixed(3)} ${c.native}`) : "—", m ? `${m.reserves.native.toFixed(3)} ${c.native} in pool` : ""],
    ["Holders", m ? String(m.holders) : "—", m?.partial ? "recent blocks only" : "on-chain"],
    ["Volume 24h", usd ? fmtUsd(vol24 * unit) : `${vol24.toFixed(3)} ${c.native}`, `${m?.trades.filter((x) => x.t > Date.now() / 1000 - 86400).length ?? 0} trades`],
  ];

  return (
    <>
      <Nav />
      <main style={{ maxWidth: 1240, width: "100%", margin: "0 auto", padding: "24px 28px 64px", display: "flex", flexDirection: "column", gap: 16 }}>
        <section className="reveal row" style={{ gap: 16, flexWrap: "wrap", padding: "6px 0 8px" }}>
          {p.image ? <img src={p.image} alt="" style={{ width: 56, height: 56, borderRadius: 16, objectFit: "cover" }} /> : <span className="av" style={{ width: 56, height: 56, borderRadius: 16, fontSize: 18 }}>{p.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>}
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div className="row"><h1 style={{ margin: 0, fontSize: 24, fontWeight: 600, letterSpacing: "-0.03em" }}>{p.name}</h1><span className="mono" style={{ fontSize: 14, color: "var(--mute)" }}>${p.ticker}</span><span className="tag">{c.short}</span><span className="tag k"><span className="dot pulse" style={{ background: "#fff" }} />Live</span></div>
            <button className="b b-g b-sm" style={{ padding: 0, minHeight: 22, alignSelf: "flex-start", fontWeight: 400 }} onClick={() => { navigator.clipboard.writeText(t.address); setCopied(true); setTimeout(() => setCopied(false), 1400); }}><span className="mono" style={{ fontSize: 12.5 }}>{short(t.address)}</span><Icon n="copy" s={13} /><span style={{ fontSize: 12 }}>{copied ? "Copied" : ""}</span></button>
          </div>
          <div className="row" style={{ marginLeft: "auto", gap: 8 }}>
            {p.vercel?.url && <a className="b b-s b-sm" href={p.vercel.url} target="_blank" rel="noreferrer">Website<Icon n="ext" s={12} /></a>}
            {c.dexscreener && <a className="b b-s b-sm" href={`https://dexscreener.com/${c.dexscreener}/${t.pair}`} target="_blank" rel="noreferrer">DexScreener<Icon n="ext" s={12} /></a>}
            <a className="b b-s b-sm" href={`${c.explorer}/token/${t.address}`} target="_blank" rel="noreferrer">Explorer<Icon n="ext" s={12} /></a>
          </div>
        </section>

        <section className="glass" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", padding: "20px 4px" }}>
          {kpis.map(([l, v, s], i) => <div key={l} style={{ display: "flex", flexDirection: "column", gap: 4, padding: "0 20px", borderLeft: i ? "1px solid var(--line)" : 0 }}><span className="eyebrow">{l}</span><span className="mono" style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.03em", whiteSpace: "nowrap" }}>{v}</span><span style={{ fontSize: 12, color: "var(--mute)" }}>{s}</span></div>)}
        </section>

        {m && <Chart title={`${p.ticker} / ${c.native === "BNB" ? "BNB" : "ETH"}`} trades={m.trades} start={{ t: Math.floor(t.launchedAt / 1000), price: t.startPrice || m.priceNative }} unit={unit} fmt={(x) => fmtShort(x, cur)} />}

        <section className="glass" style={{ padding: 20, display: "flex", gap: 24, flexWrap: "wrap", alignItems: "stretch" }}>
          <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="card-h"><h2>Liquidity</h2><span className="mono" style={{ marginLeft: "auto", fontSize: 14 }}>{m ? (usd ? fmtUsd(m.reserves.native * 2 * unit) : "") : ""}</span></div>
            <div style={{ display: "flex", height: 14, borderRadius: 99, overflow: "hidden", gap: 2, background: "var(--soft2)" }}>
              <i style={{ display: "block", width: `${share(free)}%`, background: "rgba(255,255,255,.3)", boxShadow: "inset 0 0 0 1px var(--line2)", borderRadius: 99 }} />
              <i style={{ display: "block", width: `${share(lockedActive)}%`, background: "#f5f5f7" }} />
              <i style={{ display: "block", width: `${share(dead)}%`, background: "#9a9aa0" }} />
            </div>
            <div>
              {[["Free (your wallet)", free, "rgba(255,255,255,.3)"], ["Locked", lockedActive, "#f5f5f7"], ["Burned", dead, "rgba(255,255,255,.55)"]].map(([l, v, col]) => (
                <div key={l as string} className="sum-row"><span className="row" style={{ gap: 8 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: col as string, boxShadow: "inset 0 0 0 1px var(--line2)" }} />{l as string}</span><span className="mono">{share(v as bigint).toFixed(2)}%</span></div>
              ))}
            </div>
            {m?.lp.locks.filter((l) => !l.withdrawn).map((l) => (
              <div key={l.id} className="row note" style={{ gap: 6 }}><Icon n="lock" s={12} />{share(BigInt(l.amount)).toFixed(2)}% · unlocks {new Date(l.unlockAt * 1000).toLocaleDateString()}
                {l.unlockAt * 1000 < Date.now() && isOwner && <button className="b b-s b-sm" style={{ marginLeft: "auto" }} disabled={busy} onClick={() => withdraw(l.id)}>Withdraw</button>}</div>
            ))}
          </div>
          <div style={{ flex: "2 1 460px", display: "flex", flexDirection: "column", gap: 16, paddingLeft: 24, borderLeft: "1px solid var(--line)" }}>
            <div className="seg" role="tablist" aria-label="Liquidity action" style={{ display: "flex" }}>
              {(["add", "remove", "lock", "burn"] as const).map((k) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} style={{ flex: 1, textTransform: "capitalize" }} onClick={() => { setTab(k); setArm(false); }}>{k}</button>)}
            </div>
            {tab === "add" ? (
              <div className="fade" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div style={{ position: "relative" }}><input className="in mono" style={{ fontSize: 18, minHeight: 52, paddingRight: 60 }} aria-label="Amount to add" value={addAmt} onChange={(e) => setAddAmt(e.target.value.replace(/[^0-9.]/g, ""))} /><span className="unit">{c.native}</span></div>
                <span className="note">Pairs with ≈ {m ? fmtNum((parseFloat(addAmt) || 0) / m.priceNative) : "—"} {p.ticker} from your wallet at the current price.</span>
              </div>
            ) : (
              <div className="fade" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="row" style={{ alignItems: "baseline" }}><span className="mono" style={{ fontSize: 40, fontWeight: 500, letterSpacing: "-0.04em" }}>{pct}%</span><span style={{ fontSize: 14, color: "var(--mute)" }}>of your free LP · {usd ? fmtUsd(amountVal) : ""}</span></div>
                <input type="range" min={1} max={100} value={pct} onChange={(e) => { setPct(+e.target.value); setArm(false); }} aria-label="Share of free LP" />
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>{[10, 25, 50, 75, 100].map((n) => <button key={n} className={"chip mono" + (pct === n ? " on" : "")} onClick={() => { setPct(n); setArm(false); }}>{n}%</button>)}</div>
                {tab === "lock" && <div className="row" style={{ gap: 6, flexWrap: "wrap" }}><span style={{ fontSize: 13, color: "var(--mute)", marginRight: 4 }}>Unlock</span>{DUR.map(([l, d]) => <button key={l} className={"chip" + (days === d && !date ? " on" : "")} onClick={() => { setDays(d); setDate(""); }}>{l}</button>)}<input className="in" type="date" style={{ width: 160, minHeight: 34, borderRadius: 999 }} value={date} onChange={(e) => setDate(e.target.value)} aria-label="Custom unlock date" /></div>}
                <span className="note">{tab === "remove" ? "ETH and tokens come back to your wallet. 3% slippage protection." : tab === "lock" ? "Locked LP cannot be removed until it unlocks." : "Burned LP is gone forever. That liquidity stays in the pool permanently."}</span>
              </div>
            )}
            {!isOwner && <div className="note">Connect the wallet that launched this token ({short(t.owner)}) to manage liquidity.</div>}
            {err && <div className="err" role="alert">{err}</div>}
            <button className={"ctl k" + (arm ? " arm" : "")} style={{ width: "100%" }} disabled={busy || !isOwner || !m || (tab !== "add" && free === 0n)} onClick={act}>
              {busy && <span className="spin" style={{ borderColor: "rgba(0,0,0,.2)", borderTopColor: "#0b0b0c" }} />}
              {tab === "add" ? `Add ${addAmt} ${c.native}` : arm ? `Click again to ${tab} ${pct}%` : tab === "lock" ? `Lock ${pct}% until ${new Date(unlockAt * 1000).toLocaleDateString()}` : `${tab === "remove" ? "Remove" : "Burn"} ${pct}%`}
            </button>
          </div>
        </section>

        {settings && isOwner && settings.owner.toLowerCase() === address!.toLowerCase() && (settings.buy > 0 || settings.sell > 0 || settings.maxWallet > 0n) && (
          <section className="glass" style={{ padding: 20, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ marginRight: "auto" }}><div style={{ fontWeight: 600 }}>Token settings</div><div className="note">Buy tax {settings.buy / 100}% · Sell tax {settings.sell / 100}% · Max wallet {settings.maxWallet > 0n ? fmtNum(Number(formatUnits(settings.maxWallet, 18))) : "off"}</div></div>
            {(settings.buy > 0 || settings.sell > 0) && <button className="ctl" disabled={busy} onClick={() => tokenCall("lowerTaxes", "Set taxes to 0%", [0, 0])}>Set taxes to 0%</button>}
            {settings.maxWallet > 0n && <button className="ctl" disabled={busy} onClick={() => tokenCall("removeLimits", "Remove max wallet")}>Remove max wallet</button>}
            <button className="ctl" disabled={busy} onClick={() => confirm("Renounce ownership? Nobody will be able to change taxes or limits again.") && tokenCall("renounceOwnership", "Renounce ownership")}>Renounce</button>
          </section>
        )}

        {m && m.trades.length > 0 && (
          <section className="glass" style={{ padding: "8px 6px 6px", overflowX: "auto" }}>
            <div style={{ padding: "8px 14px 4px", fontWeight: 600, fontSize: 14 }}>Recent trades</div>
            <table className="t" style={{ minWidth: 620 }}>
              <thead><tr><th scope="col" style={{ width: "14%" }}>Side</th><th scope="col" style={{ width: "20%", textAlign: "right" }}>{c.native}</th><th scope="col" style={{ width: "22%", textAlign: "right" }}>{p.ticker}</th><th scope="col" style={{ width: "24%" }}>Wallet</th><th scope="col" style={{ width: "20%", textAlign: "right" }}>Time</th></tr></thead>
              <tbody>{[...m.trades].reverse().slice(0, 12).map((x) => (
                <tr key={x.tx + x.t + x.native}><td style={{ fontWeight: 600 }}>{x.side === "buy" ? "Buy" : "Sell"}</td><td className="mono" style={{ textAlign: "right" }}>{x.native.toFixed(4)}</td><td className="mono" style={{ textAlign: "right" }}>{fmtNum(x.tokens)}</td>
                  <td className="mono"><a href={`${c.explorer}/tx/${x.tx}`} target="_blank" rel="noreferrer">{short(x.to)}</a></td><td style={{ textAlign: "right", color: "var(--mute)" }}>{new Date(x.t * 1000).toLocaleString()}</td></tr>
              ))}</tbody>
            </table>
          </section>
        )}
      </main>
    </>
  );
}
