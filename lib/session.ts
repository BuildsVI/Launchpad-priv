// Signed session cookie (HMAC-SHA256, Web Crypto so it also runs in middleware).
export const COOKIE = "lp_session";
const DAYS = 30;

const enc = new TextEncoder();
async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function makeSession(secret: string): Promise<{ value: string; maxAge: number }> {
  const exp = Date.now() + DAYS * 86400_000;
  return { value: `${exp}.${await hmac(secret, `lp:${exp}`)}`, maxAge: DAYS * 86400 };
}

export async function validSession(secret: string, value: string | undefined): Promise<boolean> {
  if (!secret || !value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const want = await hmac(secret, `lp:${exp}`);
  if (want.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

export async function samePassword(a: string, b: string): Promise<boolean> {
  // compare digests so length and content leak nothing
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let diff = 0;
  for (let i = 0; i < u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0 && b.length > 0;
}
