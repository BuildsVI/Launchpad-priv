"use client";
import { useEffect, useState } from "react";
import { Nav } from "@/components/Nav";
import { Icon } from "@/components/Icon";
import { api, short } from "@/lib/api";
import { CHAINS, platformKey } from "@/lib/chains";
import { launchFactory, lpLocker, sources } from "@/lib/contracts.generated";
import { useTx } from "@/lib/useTx";
import type { PlatformContracts } from "@/lib/types";

const FILES = Object.keys(sources);

export default function Contracts() {
  const [mode, setMode] = useState<"test" | "main">("test");
  const [file, setFile] = useState(FILES[0]);
  const [platform, setPlatform] = useState<PlatformContracts>({});
  const [busy, setBusy] = useState("");
  const [paste, setPaste] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");
  const { send } = useTx();

  useEffect(() => { api<PlatformContracts>("/api/platform").then(setPlatform).catch(() => {}); }, []);

  const deploy = async (chainId: number, router: `0x${string}`) => {
    const k = platformKey(chainId, router);
    setBusy(k); setErr("");
    try {
      const r1 = await send(chainId, "Deploy LpLocker", (w) => w.deployContract({ abi: lpLocker.abi, bytecode: lpLocker.bytecode, args: [], account: w.account!, chain: w.chain }));
      const r2 = await send(chainId, "Deploy LaunchFactory", (w) => w.deployContract({ abi: launchFactory.abi, bytecode: launchFactory.bytecode, args: [router, r1.contractAddress!], account: w.account!, chain: w.chain }));
      setPlatform(await api("/api/platform", { json: { chainId, factory: r2.contractAddress } }));
    } catch (e) { setErr(e instanceof Error ? e.message.split("\n")[0] : String(e)); } finally { setBusy(""); }
  };

  const register = async (chainId: number, k: string) => {
    setErr("");
    try { setPlatform(await api("/api/platform", { json: { chainId, factory: paste[k] } })); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
  };

  const chains = CHAINS.filter((c) => c.testnet === (mode === "test"));
  return (
    <>
      <Nav />
      <main style={{ maxWidth: 1240, width: "100%", margin: "0 auto", padding: "28px 28px 72px", display: "flex", flexDirection: "column", gap: 24 }}>
        <div className="reveal"><span className="eyebrow">Fixed and tested — the same for every launch</span><h1 style={{ margin: "8px 0 0", fontSize: 28, fontWeight: 600, letterSpacing: "-0.04em" }}>Contracts</h1>
          <p style={{ margin: "10px 0 0", color: "var(--mute)", maxWidth: 720, lineHeight: 1.6 }}>LaunchFactory creates the token and its pool in one transaction and can lock or burn LP at launch. LpLocker holds time-locked LP. Remove, lock, burn and add liquidity always run through these same contracts and the DEX router. Deploy them once per chain from your wallet.</p></div>

        <div role="radiogroup" aria-label="Network type" className="grid2">
          {([["test", "Test on testnet", "Sepolia. Free test ETH from a faucet. Launch a test token and try every button."], ["main", "Approved — mainnet", "Ethereum, Base, BNB Chain and Arbitrum. Real funds."]] as const).map(([k, t, s]) => (
            <button key={k} role="radio" aria-checked={mode === k} className={"glass lift" + (mode === k ? " sel" : "")} onClick={() => setMode(k)} style={{ padding: 22, textAlign: "left", font: "inherit", color: "var(--ink)", display: "flex", flexDirection: "column", gap: 8, cursor: "pointer" }}>
              <span style={{ fontSize: 18, fontWeight: 600 }}>{t}</span><span style={{ fontSize: 14, color: "var(--mute)", lineHeight: 1.5 }}>{s}</span>
            </button>
          ))}
        </div>

        <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
          <section className="glass" style={{ flex: "1 1 420px", padding: "8px 20px" }}>
            {chains.flatMap((c) => c.dexes.map((d) => {
              const k = platformKey(c.id, d.router), dep = platform[k];
              return (
                <div key={k} style={{ padding: "16px 0", borderTop: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 10 }}>
                  <div className="row"><span style={{ fontWeight: 600 }}>{c.name}</span><span className="tag">{d.name}</span><span className={"tag " + (dep ? "k" : "o")} style={{ marginLeft: "auto" }}>{dep ? "Ready" : "Not deployed"}</span></div>
                  {dep ? (
                    <div className="note mono" style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                      <a href={`${c.explorer}/address/${dep.factory}`} target="_blank" rel="noreferrer">Factory {short(dep.factory)}</a>
                      <a href={`${c.explorer}/address/${dep.locker}`} target="_blank" rel="noreferrer">Locker {short(dep.locker)}</a>
                    </div>
                  ) : (
                    <div className="row" style={{ flexWrap: "wrap" }}>
                      <button className="b b-p b-sm" disabled={!!busy} onClick={() => deploy(c.id, d.router)}>{busy === k && <span className="spin" />}Deploy from my wallet</button>
                      <input className="in mono" style={{ minHeight: 32, flex: 1, minWidth: 180, fontSize: 12 }} placeholder="or paste an existing factory 0x…" value={paste[k] ?? ""} onChange={(e) => setPaste({ ...paste, [k]: e.target.value })} />
                      {paste[k] && <button className="b b-s b-sm" onClick={() => register(c.id, k)}>Use it</button>}
                    </div>
                  )}
                </div>
              );
            }))}
            {err && <div className="err" style={{ padding: "0 0 14px" }}>{err}</div>}
            <div className="note" style={{ padding: "4px 0 16px" }}>Two transactions: LpLocker, then LaunchFactory pointed at the DEX router and the locker. Gas only, no fees.</div>
            {mode === "test" && <a className="b b-p" href="/launch?chain=sepolia" style={{ marginBottom: 16 }}>Launch a test token on Sepolia<Icon n="arrow" s={15} /></a>}
          </section>

          <section className="glass" style={{ flex: "999 1 560px", minWidth: 0, padding: 10 }}>
            <div className="row" style={{ padding: "4px 6px 10px", flexWrap: "wrap" }}>
              <div className="seg" role="tablist" aria-label="Files" style={{ padding: 2 }}>{FILES.map((f) => <button key={f} role="tab" aria-selected={file === f} className={file === f ? "on" : ""} onClick={() => setFile(f)} style={{ minHeight: 30, fontFamily: "JetBrains Mono, monospace", fontSize: 12 }}>{f}</button>)}</div>
              <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}><span className="tag k">Compiled · solc 0.8.24</span><span className="tag">Tested on Uniswap V2</span></span>
            </div>
            <div className="solid codebox" style={{ borderRadius: 14, padding: "20px 22px" }}>{sources[file]}</div>
          </section>
        </div>
      </main>
    </>
  );
}
