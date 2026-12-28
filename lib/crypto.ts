import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { ENV } from "./env";

// AES-256-GCM for API keys and OAuth tokens kept in the store.
function key() {
  if (!ENV.encryptionKey) throw new Error("ENCRYPTION_KEY is not set");
  return createHash("sha256").update(ENV.encryptionKey).digest();
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), ct.toString("base64")].join(":");
}

export function open(sealed: string): string {
  const [ver, iv, tag, ct] = sealed.split(":");
  if (ver !== "v1") throw new Error("Unknown secret format");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64")), d.final()]).toString("utf8");
}

export const mask = (s: string) => (s.length > 8 ? `${s.slice(0, 6)}…${s.slice(-4)}` : "••••");
