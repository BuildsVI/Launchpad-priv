// Local stand-in for Anthropic, OpenAI, GitHub and Vercel, used by scripts/e2e-connectors.mjs.
// It checks auth headers and request shapes the way the real APIs do, keeps state in memory and logs every call.
import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.MOCK_PORT || 4010);
const KEYS = { anthropic: "sk-ant-test", openai: "sk-test", github: "ghp_test", vercel: "vc_test" };
export const log = [];
const sha = () => crypto.randomBytes(20).toString("hex");
const repos = new Map(); // full -> { private, branch, head?, commits: Map, blobs: Map, trees: Map }
const projects = new Map(); // name -> { id, name, link }
const deployments = new Map();
const domains = new Map(); // projectId -> [names]
const PAGE = '<!doctype html><html><head><title>Test</title></head><body><h1>Lumen Moth</h1><a data-token-href="buy">Buy</a><span data-token="address"></span></body></html>';

function send(res, code, body, headers = {}) { res.writeHead(code, { "content-type": "application/json", ...headers }); res.end(body === undefined ? "" : JSON.stringify(body)); }
const need = (cond, res, code, msg) => { if (!cond) { send(res, code, { message: msg, error: { message: msg } }); return false; } return true; };

async function body(req) { let b = ""; for await (const c of req) b += c; return b; }

function sse(res, chunks) {
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const c of chunks) res.write(`data: ${JSON.stringify(c)}\n\n`);
  res.end();
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const raw = await body(req);
  let j = {};
  try { j = raw ? JSON.parse(raw) : {}; } catch { j = Object.fromEntries(new URLSearchParams(raw)); }
  const p = url.pathname;
  log.push(`${req.method} ${p}${url.search}`);
  const auth = req.headers.authorization ?? "";

  // ---------- Anthropic ----------
  if (p === "/v1/messages") {
    if (!need(req.headers["x-api-key"] === KEYS.anthropic, res, 401, "invalid x-api-key")) return;
    if (!need(req.headers["anthropic-version"] && j.model && j.max_tokens && Array.isArray(j.messages), res, 400, "bad request")) return;
    const sys = String(j.system ?? "");
    const text = sys.includes("JSON") ? JSON.stringify({ name: "Lumen Moth", ticker: "MOTH", ideas: [{ title: "Monochrome", summary: "Huge type", style: "black and white" }, { title: "Editorial", summary: "Serif", style: "paper" }, { title: "Loud", summary: "Mascot", style: "big" }] })
      : sys.toLowerCase().includes("html") ? "```html\n" + PAGE + "\n```" : "OK";
    if (j.stream) return sse(res, [{ type: "message_start" }, ...text.match(/[\s\S]{1,40}/g).map((t) => ({ type: "content_block_delta", delta: { type: "text_delta", text: t } })), { type: "message_stop" }]);
    return send(res, 200, { content: [{ type: "text", text }] });
  }
  // ---------- OpenAI ----------
  if (p === "/v1/chat/completions") {
    if (!need(auth === `Bearer ${KEYS.openai}`, res, 401, "Incorrect API key provided")) return;
    if (!need(j.model && Array.isArray(j.messages), res, 400, "bad request")) return;
    const text = "OK";
    if (j.stream) { res.writeHead(200, { "content-type": "text/event-stream" }); res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`); return res.end(); }
    return send(res, 200, { choices: [{ message: { content: text } }] });
  }

  // ---------- GitHub OAuth ----------
  if (p === "/login/oauth/access_token") {
    if (!need(j.client_id === "gh-client" && j.client_secret === "gh-secret" && j.code === "gh-code" && j.redirect_uri, res, 200, "bad_verification_code")) return;
    return send(res, 200, { access_token: KEYS.github, token_type: "bearer", scope: "repo,read:user" });
  }
  // ---------- GitHub REST ----------
  if (p === "/user" || p === "/user/repos" || p.startsWith("/repos/")) {
    if (!need(auth === `Bearer ${KEYS.github}`, res, 401, "Bad credentials")) return;
    if (p === "/user") return send(res, 200, { login: "builder", avatar_url: "https://avatars/x" });
    if (p === "/user/repos" && req.method === "GET") return send(res, 200, [...repos.entries()].map(([full, r]) => ({ full_name: full, private: r.private, default_branch: r.branch, pushed_at: new Date().toISOString() })));
    if (p === "/user/repos" && req.method === "POST") {
      const full = `builder/${j.name}`;
      if (!need(!repos.has(full), res, 422, "name already exists on this account")) return;
      const r = { private: !!j.private, branch: "main", commits: new Map(), blobs: new Map(), trees: new Map(), head: undefined };
      if (j.auto_init) { const t = sha(), c = sha(); r.trees.set(t, { README: true }); r.commits.set(c, { tree: t }); r.head = c; }
      repos.set(full, r);
      return send(res, 201, { full_name: full, default_branch: "main", private: r.private, id: repos.size });
    }
    const m = p.match(/^\/repos\/([^/]+\/[^/]+)(\/.*)?$/);
    const full = m[1], rest = m[2] ?? "", r = repos.get(full);
    if (!need(!!r, res, 404, "Not Found")) return;
    if (!rest) return send(res, 200, { full_name: full, default_branch: r.branch, private: r.private, id: 1 });
    if (rest === `/git/ref/heads/${r.branch}`) return r.head ? send(res, 200, { object: { sha: r.head } }) : send(res, 409, { message: "Git Repository is empty." });
    if (rest.startsWith("/git/commits/") && req.method === "GET") { const c = r.commits.get(rest.split("/").pop()); return need(!!c, res, 404, "Not Found") && send(res, 200, { sha: rest.split("/").pop(), tree: { sha: c.tree } }); }
    if (rest === "/contents/README.md" && req.method === "PUT") { if (!need(j.message && j.content, res, 422, "Invalid")) return; const t = sha(), c = sha(); r.trees.set(t, {}); r.commits.set(c, { tree: t }); r.head = c; return send(res, 201, { commit: { sha: c } }); }
    if (!need(!!r.head, res, 409, "Git Repository is empty.")) return;
    if (rest === "/git/blobs") { if (!need(j.encoding === "base64" && typeof j.content === "string", res, 422, "Invalid blob")) return; const s = sha(); r.blobs.set(s, Buffer.from(j.content, "base64").toString()); return send(res, 201, { sha: s }); }
    if (rest === "/git/trees") { if (!need(r.trees.has(j.base_tree) && j.tree.every((e) => r.blobs.has(e.sha) && e.mode === "100644"), res, 422, "tree.sha / base_tree invalid")) return; const s = sha(); r.trees.set(s, Object.fromEntries(j.tree.map((e) => [e.path, r.blobs.get(e.sha)]))); return send(res, 201, { sha: s }); }
    if (rest === "/git/commits" && req.method === "POST") { if (!need(r.trees.has(j.tree) && j.parents?.[0] === r.head, res, 422, "Invalid commit")) return; const s = sha(); r.commits.set(s, { tree: j.tree, message: j.message }); return send(res, 201, { sha: s }); }
    if (rest === `/git/refs/heads/${r.branch}` && req.method === "PATCH") { if (!need(r.commits.has(j.sha), res, 422, "Reference update failed")) return; r.head = j.sha; r.files = r.trees.get(r.commits.get(j.sha).tree); return send(res, 200, { object: { sha: j.sha } }); }
    return send(res, 404, { message: "Not Found" });
  }

  // ---------- Vercel ----------
  if (p === "/v2/oauth/access_token") {
    if (!need(j.client_id === "vc-client" && j.client_secret === "vc-secret" && j.code === "vc-code", res, 400, "invalid_grant")) return;
    return send(res, 200, { access_token: KEYS.vercel, team_id: "team_1" });
  }
  if (p.startsWith("/v")) {
    if (!need(auth === `Bearer ${KEYS.vercel}`, res, 403, "Not authorized")) return;
    if (p === "/v2/user") return send(res, 200, { user: { username: "builder" } });
    if (p.startsWith("/v2/teams/")) return send(res, 200, { name: "Builder Team" });
    let m;
    if ((m = p.match(/^\/v9\/projects\/([^/]+)$/)) && req.method === "GET") { const pr = projects.get(decodeURIComponent(m[1])); return pr ? send(res, 200, pr) : send(res, 404, { error: { code: "not_found", message: "Project not found" } }); }
    if (p === "/v11/projects" && req.method === "POST") {
      if (!need(j.name && !projects.has(j.name), res, 409, "Project already exists")) return;
      if (j.gitRepository) return send(res, 400, { error: { code: "repo_not_found", message: "To link a GitHub repository, you need to install the GitHub integration first." } });
      const pr = { id: "prj_" + sha().slice(0, 10), name: j.name, link: null }; projects.set(j.name, pr); return send(res, 200, pr);
    }
    if (p === "/v13/deployments" && req.method === "POST") {
      if (!need(projects.has(j.project) && Array.isArray(j.files) && j.files.length && j.target === "production", res, 400, "bad deployment")) return;
      if (!need(j.files.some((f) => f.file === "index.html") && j.files.every((f) => typeof f.data === "string"), res, 400, "files invalid")) return;
      const d = { id: "dpl_" + sha().slice(0, 10), url: `${j.project}-abc.vercel.app`, readyState: "BUILDING", polls: 0, files: j.files.map((f) => f.file) };
      deployments.set(d.id, d); return send(res, 200, d);
    }
    if ((m = p.match(/^\/v13\/deployments\/([^/]+)$/))) { const d = deployments.get(m[1]); if (!need(!!d, res, 404, "not found")) return; d.polls++; if (d.polls >= 2) d.readyState = "READY"; return send(res, 200, d); }
    if (p === "/v1/registrar/domains/search") { if (!need(Array.isArray(j.domains), res, 400, "domains required")) return; return send(res, 200, { results: j.domains.map((d, i) => ({ domain: d, available: i % 2 === 0, price: 12 + i, renewalPrice: 14, years: 1, premium: false })) }); }
    if ((m = p.match(/^\/v1\/registrar\/domains\/([^/]+)\/buy$/))) {
      const c = j.contactInformation ?? {};
      if (!need(j.expectedPrice > 0 && j.years === 1 && ["firstName", "lastName", "email", "phone", "address1", "city", "state", "zip", "country"].every((k) => c[k]), res, 400, "contactInformation invalid")) return;
      return send(res, 200, { orderId: "ord_" + sha().slice(0, 8) });
    }
    if ((m = p.match(/^\/v10\/projects\/([^/]+)\/domains$/)) && req.method === "POST") {
      const list = domains.get(m[1]) ?? []; if (list.includes(j.name)) return send(res, 409, { error: { code: "domain_already_in_use", message: "in use" } });
      list.push(j.name); domains.set(m[1], list); return send(res, 200, { name: j.name, verified: false, verification: [{ type: "TXT", domain: `_vercel.${j.name}`, value: "vc-domain-verify" }] });
    }
    if ((m = p.match(/^\/v9\/projects\/([^/]+)\/domains\/([^/]+)$/))) return send(res, 200, { name: m[2], verified: true });
    return send(res, 404, { error: { code: "not_found", message: `No mock for ${req.method} ${p}` } });
  }
  send(res, 404, { message: "unknown" });
});

server.listen(PORT, () => console.log(`mock APIs on :${PORT}`));
export const state = { repos, projects, deployments, domains };
