import "server-only";

const v = (k: string) => (process.env[k] ?? "").trim();

/** Everything secret lives in Vercel env vars or, encrypted, in the store. Nothing is committed. */
export const ENV = {
  password: v("LAUNCHPAD_PASSWORD"),
  sessionSecret: v("SESSION_SECRET") || v("LAUNCHPAD_PASSWORD"),
  encryptionKey: v("ENCRYPTION_KEY") || v("SESSION_SECRET"),
  appUrl: v("APP_URL") || (v("VERCEL_PROJECT_PRODUCTION_URL") ? `https://${v("VERCEL_PROJECT_PRODUCTION_URL")}` : "http://localhost:3000"),
  kvUrl: v("KV_REST_API_URL") || v("UPSTASH_REDIS_REST_URL"),
  kvToken: v("KV_REST_API_TOKEN") || v("UPSTASH_REDIS_REST_TOKEN"),
  github: { clientId: v("GITHUB_CLIENT_ID"), clientSecret: v("GITHUB_CLIENT_SECRET") },
  vercel: { slug: v("VERCEL_INTEGRATION_SLUG"), clientId: v("VERCEL_CLIENT_ID"), clientSecret: v("VERCEL_CLIENT_SECRET") },
};
