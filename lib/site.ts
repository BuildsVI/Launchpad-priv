import type { Project } from "./types";
import { chainById } from "./chains";

// Injected into every generated site: fills data-token hooks from /token.json, so after launch
// Launchpad only has to update that one file.
export const RUNTIME = `<script data-launchpad="runtime">(function(){function f(t){if(!t)return;document.querySelectorAll('[data-token]').forEach(function(e){var k=e.getAttribute('data-token');if(t[k]!=null&&t[k]!=='')e.textContent=t[k]});document.querySelectorAll('[data-token-href]').forEach(function(e){var k=e.getAttribute('data-token-href');if(t.links&&t.links[k])e.setAttribute('href',t.links[k])})}if(window.__TOKEN__){f(window.__TOKEN__)}else{fetch('/token.json',{cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(f).catch(function(){})}})();</script>`;

export function withRuntime(html: string, inline?: object): string {
  const clean = html.replace(/<script data-launchpad="(runtime|data)">[\s\S]*?<\/script>/g, "");
  const data = inline ? `<script data-launchpad="data">window.__TOKEN__=${JSON.stringify(inline).replace(/</g, "\\u003c")};</script>` : "";
  const inject = data + RUNTIME;
  return /<\/body>/i.test(clean) ? clean.replace(/<\/body>/i, `${inject}</body>`) : clean + inject;
}

export function tokenJson(p: Project) {
  const t = p.token;
  const c = t ? chainById(t.chainId) : undefined;
  return {
    name: p.name,
    ticker: p.ticker,
    address: t?.address ?? "Coming soon",
    chain: c?.name ?? "",
    links: t && c
      ? {
          buy: c.dexes.find((d) => d.router.toLowerCase() === t.router.toLowerCase())?.key === "cake2"
            ? `https://pancakeswap.finance/swap?outputCurrency=${t.address}`
            : `https://app.uniswap.org/swap?chain=${c.key === "eth" ? "mainnet" : c.key === "arb" ? "arbitrum" : c.key === "bnb" ? "bnb" : c.key}&outputCurrency=${t.address}`,
          chart: c.dexscreener ? `https://dexscreener.com/${c.dexscreener}/${t.pair}` : `${c.explorer}/address/${t.pair}`,
          explorer: `${c.explorer}/token/${t.address}`,
        }
      : {},
  };
}

export function siteFiles(p: Project): Record<string, string> {
  if (!p.html) throw new Error("Build the website first");
  return {
    "index.html": withRuntime(p.html),
    "token.json": JSON.stringify(tokenJson(p), null, 2) + "\n",
    "vercel.json": JSON.stringify({ cleanUrls: true, headers: [{ source: "/token.json", headers: [{ key: "Cache-Control", value: "no-store" }] }] }, null, 2) + "\n",
    ...(p.image ? { "logo.png": p.image } : {}),
    "README.md": `# ${p.name} ($${p.ticker})\n\nToken website made with Launchpad. \`index.html\` is the page, \`token.json\` holds the live token data.\n`,
  };
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "token-site";
