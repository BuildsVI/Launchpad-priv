import { ok } from "@/lib/http";
export const dynamic = "force-dynamic";

// Native coin prices in USD (public CoinGecko endpoint, cached 60 s). Used only for display.
export async function GET() {
  try {
    const r = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=ethereum,binancecoin&vs_currencies=usd", { next: { revalidate: 60 } });
    const j = await r.json();
    return ok({ ETH: j?.ethereum?.usd ?? null, BNB: j?.binancecoin?.usd ?? null });
  } catch { return ok({ ETH: null, BNB: null }); }
}
