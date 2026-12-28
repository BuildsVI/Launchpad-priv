// External API hosts. Overridable only for local tests against a mock server (see scripts/mock-apis.mjs).
const env = (k: string, d: string) => (process.env[k] || d).replace(/\/+$/, "");
export const HOSTS = {
  anthropic: env("TEST_ANTHROPIC_API", "https://api.anthropic.com"),
  openai: env("TEST_OPENAI_API", "https://api.openai.com"),
  githubApi: env("TEST_GITHUB_API", "https://api.github.com"),
  github: env("TEST_GITHUB_WEB", "https://github.com"),
  vercelApi: env("TEST_VERCEL_API", "https://api.vercel.com"),
};
