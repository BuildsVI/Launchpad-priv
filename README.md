# Launchpad

A private studio that takes a token from idea to live: describe the site in a chat with your own AI model, ship it to GitHub + Vercel (with a domain), launch the token on Ethereum, Base, BNB Chain or Arbitrum, then manage liquidity (add, remove, lock, burn) and watch the chart.

```
app/            Next.js pages (Dashboard, Studio, Contracts, Launch, Token) + API routes
components/     UI pieces (connectors, ship sheet, chart, toasts)
lib/            server + client logic (AI, GitHub, Vercel, store, chain reads)
contracts/      Solidity: LaunchFactory, LaunchToken, LpLocker + tests (Hardhat)
```

## How it fits together

| Piece | What it does |
|---|---|
| **AI model** | Your Anthropic or OpenAI key (or any OpenAI-compatible endpoint). Generates 3 directions, builds the site, applies edits. The key is tested, then stored encrypted. |
| **GitHub** | OAuth app or personal token. Creates or picks a repo and pushes the site (`index.html`, `token.json`, `vercel.json`, logo). |
| **Vercel** | Integration OAuth or access token. Creates the project, deploys the files, searches/buys a domain and attaches it. |
| **Wallet** | MetaMask, Rabby, Phantom, Coinbase, WalletConnect. Signs every on-chain action. The server never holds a private key. |

### Fixed contracts
The liquidity functions are **not** generated per user. They live in three audited-style contracts that are deployed **once per chain** and shared:

- `LaunchFactory` creates the token + pool in one transaction, adds liquidity, and can lock and/or burn part of the LP at launch.
- `LpLocker` holds locked LP until its unlock date (lock, extend, withdraw).
- `LaunchToken` fixed supply; optional buy/sell tax (max 5%) and max wallet. The owner can only lower taxes, remove limits or renounce.

Add / Remove / Lock / Burn always run the same standard calls against the Uniswap V2 (or PancakeSwap V2) router, the pair and the locker.

## Setup

1. **Deploy on Vercel**: import this repo, then add the variables from `.env.example`.
2. **Storage**: Vercel → Storage → create an Upstash Redis (KV) store and connect it to the project (fills `KV_REST_API_URL` / `KV_REST_API_TOKEN`).
3. **Secrets**: set `LAUNCHPAD_PASSWORD`, and generate `SESSION_SECRET` and `ENCRYPTION_KEY` with `openssl rand -hex 32`. Set `APP_URL` to your deployment URL.
4. **GitHub OAuth app** (optional): github.com → Settings → Developer settings → OAuth Apps → New. Callback URL: `{APP_URL}/api/connections/github/callback`. Copy the client id/secret.
5. **Vercel integration** (optional): vercel.com → Integrations Console → Create. Redirect URL: `{APP_URL}/api/connections/vercel/callback`. Copy slug, client id and secret.
6. **WalletConnect** (optional): create a project at cloud.reown.com and set `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`.
7. Open the app, log in, connect the AI model, GitHub, Vercel and your wallet.
8. **Contracts page**: pick *Testnet* (Sepolia) first and deploy the locker + factory with your wallet. When happy, switch to *Approved → mainnet* and deploy once per chain you use.

Without OAuth apps, the connect dialogs accept a GitHub personal token (scope `repo`) and a Vercel access token.

## Develop

```bash
npm install
cp .env.example .env.local   # fill LAUNCHPAD_PASSWORD, SESSION_SECRET, ENCRYPTION_KEY
npm run dev

# contracts
cd contracts && npm install && npm test
npm run contracts:build      # regenerates lib/contracts.generated.ts
```

## Testing the connectors

`scripts/e2e-connectors.mjs` drives the running app through every connector: login, AI key check (Claude and OpenAI), GitHub token + OAuth, Vercel token + OAuth, ideas/build/edit streaming, repo create + push, Vercel deploy, domain search/buy/attach, and, with a local chain, the shared contracts, a launch, `token.json` update and market data. External APIs are served by `scripts/mock-apis.mjs`, so nothing real is touched.

```bash
# terminal 1: local chain with Uniswap V2 (optional, for the on-chain part)
cd contracts && npx hardhat node
# terminal 2: build + start the app pointed at the mock APIs
export LAUNCHPAD_PASSWORD=test-password SESSION_SECRET=$(openssl rand -hex 32) ENCRYPTION_KEY=$(openssl rand -hex 32) APP_URL=http://127.0.0.1:3100
export GITHUB_CLIENT_ID=gh-client GITHUB_CLIENT_SECRET=gh-secret VERCEL_INTEGRATION_SLUG=launchpad-test VERCEL_CLIENT_ID=vc-client VERCEL_CLIENT_SECRET=vc-secret
export TEST_ANTHROPIC_API=http://127.0.0.1:4010 TEST_OPENAI_API=http://127.0.0.1:4010 TEST_GITHUB_API=http://127.0.0.1:4010 TEST_GITHUB_WEB=http://127.0.0.1:4010 TEST_VERCEL_API=http://127.0.0.1:4010
npm run build && npx next start -p 3100
# terminal 3 (same env)
npx tsx scripts/e2e-connectors.mjs      # add LOCAL_ROUTER=<router> CONTRACTS_JS=$PWD/lib/contracts.generated.ts for the chain part
```

The `TEST_*` variables only exist for this test; never set them in production.

## Notes

- Testnet is Sepolia (the only official Uniswap V2 testnet).
- The OpenAI connection uses an API key; "Sign in with ChatGPT" is not available to third-party apps.
- Chart candles come from on-chain Swap events; trade times are interpolated between blocks.
- Domain purchase needs a registrant contact, which you fill in once inside the app.
- Nothing secret lives in this repo. All keys are environment variables or encrypted in your own store.
