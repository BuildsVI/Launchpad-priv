// End-to-end test of every connector against the running app (next start) + scripts/mock-apis.mjs + a local chain.
// Usage: see README "Testing the connectors". Exits non-zero on the first failure.
import { createPublicClient, createWalletClient, http, parseEther } from "viem";
import { hardhat } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import { readFileSync, existsSync } from "node:fs";
import { state } from "./mock-apis.mjs";

const APP = process.env.APP || "http://127.0.0.1:3100";
const PASS = process.env.LAUNCHPAD_PASSWORD || "test-password";
let cookie = "";
let passed = 0;
const ok = (cond, msg) => { if (!cond) { console.error("✗ " + msg); process.exit(1); } passed++; console.log("✓ " + msg); };

async function call(path, init = {}) {
  const r = await fetch(APP + path, { redirect: "manual", ...init, headers: { "content-type": "application/json", cookie, ...(init.headers ?? {}) } });
  const set = r.headers.get("set-cookie");
  if (set && set.includes("lp_session=")) cookie = set.split(";")[0];
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: r.status, body, headers: r.headers };
}
const post = (p, j, m = "POST") => call(p, { method: m, body: JSON.stringify(j) });
const stream = async (p, j) => { const r = await fetch(APP + p, { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify(j) }); return r.text(); };

// ---- session
ok((await call("/api/connections")).status === 401, "API is locked without a session");
ok((await post("/api/login", { password: "wrong" })).status === 401, "wrong password is rejected");
ok((await post("/api/login", { password: PASS })).status === 200 && cookie, "login sets the session cookie");

// ---- AI model
let r = await post("/api/connections/ai", { provider: "anthropic", key: "sk-ant-WRONG" });
ok(r.status >= 400 && /Claude/.test(r.body.error), `wrong Claude key fails before saving (${r.body.error})`);
r = await post("/api/connections/ai", { provider: "openai", key: "sk-test" });
ok(r.status === 200 && r.body.ai?.provider === "openai", "ChatGPT/OpenAI key is tested and saved");
r = await post("/api/connections/ai", { provider: "anthropic", key: "sk-ant-test" });
ok(r.status === 200 && r.body.ai?.provider === "anthropic" && !JSON.stringify(r.body).includes("sk-ant-test"), "Claude key is tested and saved, never sent back");
if (existsSync(".data/store.json")) ok(!readFileSync(".data/store.json", "utf8").includes("sk-ant-test"), "the key is encrypted at rest");

// ---- GitHub: token, then OAuth
r = await post("/api/connections/github", { token: "ghp_WRONG" });
ok(r.status >= 400 && /Bad credentials/.test(r.body.error), "wrong GitHub token is rejected");
r = await call("/api/connections/github/start");
const ghLoc = r.headers.get("location") ?? "";
const ghState = new URL(ghLoc).searchParams.get("state");
const ghCookie = (r.headers.get("set-cookie") ?? "").split(";")[0];
ok(r.status === 307 && ghLoc.startsWith("https://github.com/login/oauth/authorize") && /scope=repo/.test(ghLoc) && ghState, "GitHub OAuth start redirects to GitHub with state + repo scope");
r = await call(`/api/connections/github/callback?code=gh-code&state=bad`, { headers: { cookie: `${cookie}; ${ghCookie}` } });
ok(/error=github_state/.test(r.headers.get("location")), "GitHub callback refuses a wrong state");
r = await call(`/api/connections/github/callback?code=gh-code&state=${ghState}`, { headers: { cookie: `${cookie}; ${ghCookie}` } });
ok(/connected=github/.test(r.headers.get("location")), "GitHub OAuth callback exchanges the code and connects");
ok((await call("/api/connections")).body.github?.login === "builder", "GitHub account shows as connected");

// ---- Vercel: token, then OAuth
r = await post("/api/connections/vercel", { token: "vc_WRONG" });
ok(r.status >= 400, "wrong Vercel token is rejected");
r = await call("/api/connections/vercel/start");
const vcLoc = r.headers.get("location") ?? "";
const vcState = new URL(vcLoc).searchParams.get("state");
const vcCookie = (r.headers.get("set-cookie") ?? "").split(";")[0];
ok(r.status === 307 && /vercel\.com\/integrations\/launchpad-test\/new/.test(vcLoc), "Vercel OAuth start opens the integration install page");
r = await call(`/api/connections/vercel/callback?code=vc-code&state=${vcState}`, { headers: { cookie: `${cookie}; ${vcCookie}` } });
ok(/connected=vercel/.test(r.headers.get("location")), "Vercel OAuth callback exchanges the code and connects");
const conns = (await call("/api/connections")).body;
ok(conns.vercel?.team === "Builder Team", "Vercel team shows as connected");

// ---- Studio: ideas, build, edit
const proj = (await post("/api/projects", {})).body;
ok(proj.id, "project created");
r = await post("/api/ai", { projectId: proj.id, task: "ideas", message: "A calm landing page for a small token" });
ok(r.status === 200 && r.body.chat.at(-1).ideas.length === 3 && r.body.ticker === "MOTH", "AI returns 3 directions, name and ticker");
let out = await stream("/api/ai", { projectId: proj.id, task: "build", idea: r.body.chat.at(-1).ideas[0] });
ok(out.endsWith("\u0000DONE"), "AI build streams and finishes");
ok(/<html/.test((await call(`/api/projects/${proj.id}`)).body.html), "built page is saved");
out = await stream("/api/ai", { projectId: proj.id, task: "edit", message: "bigger headline" });
ok(out.endsWith("\u0000DONE"), "AI edit streams and finishes");

// ---- Ship: repo, deploy, domain
r = await post("/api/ship", { projectId: proj.id, step: "repo", name: "lumen-moth-site", private: true });
ok(r.status === 200 && r.body.project.repo.full === "builder/lumen-moth-site", `repo created and pushed (${r.body.error ?? "ok"})`);
const files = state.repos.get("builder/lumen-moth-site").files;
ok(files["index.html"] && files["token.json"] && files["vercel.json"], "repo has index.html, token.json and vercel.json");
r = await post("/api/ship", { projectId: proj.id, step: "repo", mode: "select", full: "builder/lumen-moth-site" });
ok(r.status === 200, "push again to an existing repo (update commit)");
ok((await call("/api/github/repos")).body.some?.((x) => x.full === "builder/lumen-moth-site"), "repo list shows the repo");
r = await post("/api/ship", { projectId: proj.id, step: "deploy" });
ok(r.status === 200 && r.body.deploymentId && r.body.project.vercel.gitLinked === false, `Vercel project + deployment (git link falls back cleanly) (${r.body.error ?? "ok"})`);
let st; for (let i = 0; i < 5; i++) { st = (await call(`/api/ship?deployment=${r.body.deploymentId}`)).body; if (st.state === "READY") break; }
ok(st.state === "READY", "deployment reaches READY");
r = await call("/api/domains?q=lumenmoth");
ok(r.status === 200 && r.body.length === 6 && r.body[0].domain === "lumenmoth.com", "domain search across TLDs");
r = await post("/api/domains", { domain: "lumenmoth.com", price: 12, projectId: proj.id });
ok(r.status >= 400 && /contact/i.test(r.body.error), "buying needs the registrant contact first");
r = await post("/api/settings", { contact: { firstName: "A", lastName: "B", email: "a@b.co", phone: "+1.5555550100", address1: "1 Main St", city: "Springfield", state: "IL", zip: "62701", country: "us" } }, "PUT");
ok(r.status === 200 && r.body.contact.country === "US", "contact saved");
r = await post("/api/domains", { domain: "lumenmoth.com", price: 12, projectId: proj.id });
ok(r.status === 200 && r.body.orderId && r.body.attached?.name === "lumenmoth.com", "domain bought and attached to the project");
r = await post("/api/ship", { projectId: proj.id, step: "domain", domain: "lumenmoth.com" });
ok(r.status === 200 && r.body.project.vercel.url === "https://lumenmoth.com", "attach domain step is idempotent");

// ---- Wallet + chain: shared contracts, launch, token page data
if (process.env.LOCAL_ROUTER) {
  const acct = privateKeyToAccount("0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80");
  const w = createWalletClient({ account: acct, chain: hardhat, transport: http("http://127.0.0.1:8545") });
  const pc = createPublicClient({ chain: hardhat, transport: http("http://127.0.0.1:8545") });
  const { launchFactory, lpLocker } = await import(process.env.CONTRACTS_JS);
  const wait = (h) => pc.waitForTransactionReceipt({ hash: h });
  const locker = (await wait(await w.deployContract({ abi: lpLocker.abi, bytecode: lpLocker.bytecode }))).contractAddress;
  const factory = (await wait(await w.deployContract({ abi: launchFactory.abi, bytecode: launchFactory.bytecode, args: [process.env.LOCAL_ROUTER, locker] }))).contractAddress;
  r = await post("/api/platform", { chainId: 31337, factory });
  ok(r.status === 200 && Object.values(r.body).some((v) => v.locker.toLowerCase() === locker.toLowerCase()), "platform contracts verified on-chain and saved");
  const h = await w.writeContract({ address: factory, abi: launchFactory.abi, functionName: "launch", value: parseEther("1"), args: [{ name: "Lumen Moth", symbol: "MOTH", supply: parseEther("1000000000"), allocations: [], feeWallet: acct.address, buyTaxBps: 0, sellTaxBps: 0, maxWalletBps: 0, lockBps: 5000, unlockAt: BigInt(Math.floor(Date.now() / 1000) + 86400 * 30), burnBps: 0 }] });
  await wait(h);
  r = await post("/api/tokens", { projectId: proj.id, chainId: 31337, txHash: h });
  ok(r.status === 200 && r.body.project.token.address && r.body.notes.length === 0, `token recorded from the receipt; site repushed + redeployed (${JSON.stringify(r.body.notes ?? r.body.error)})`);
  ok(JSON.parse(state.repos.get("builder/lumen-moth-site").files["token.json"]).address === r.body.project.token.address, "token.json in the repo has the live address");
  r = await call(`/api/market?projectId=${proj.id}`);
  ok(r.status === 200 && r.body.priceNative > 0 && r.body.lp.locks.length === 1, `market data: price, reserves and the LP lock (${r.body.error ?? "ok"})`);
}

// ---- Disconnect
for (const k of ["ai", "github", "vercel"]) { r = await call(`/api/connections/${k}`, { method: "DELETE" }); ok(r.status === 200 && !r.body[k], `${k} disconnects`); }
console.log(`\nAll ${passed} checks passed.`);
process.exit(0);
