import { NextRequest } from "next/server";
import { complete, DEFAULT_MODELS } from "@/lib/ai";
import { patchConnections, publicView } from "@/lib/connections";
import { mask, seal } from "@/lib/crypto";
import { fail, ok } from "@/lib/http";
import type { AiProvider } from "@/lib/types";
export const dynamic = "force-dynamic";

// Saves the AI model after one real test call, so a wrong key fails here and not mid-build.
export async function POST(req: NextRequest) {
  try {
    const b = await req.json();
    const provider = (["anthropic", "openai", "compatible"].includes(b.provider) ? b.provider : "anthropic") as AiProvider;
    const key = String(b.key ?? "").trim();
    const model = String(b.model ?? "").trim() || DEFAULT_MODELS[provider];
    const baseUrl = provider === "compatible" ? String(b.baseUrl ?? "").trim() : undefined;
    if (!key) throw new Error("Paste an API key");
    if (!model) throw new Error("Choose a model");
    if (provider === "compatible" && !/^https:\/\//.test(baseUrl ?? "")) throw new Error("Base URL must start with https://");
    const reply = await complete({ provider, model, key, baseUrl }, "Reply with the single word OK.", [{ role: "user", content: "ping" }], 10);
    if (!reply) throw new Error("The model answered with nothing. Check the model name.");
    const c = await patchConnections({ ai: { provider, model, baseUrl, key: seal(key), hint: mask(key), at: Date.now() } });
    return ok(publicView(c));
  } catch (e) { return fail(e); }
}

export async function DELETE() {
  try { return ok(publicView(await patchConnections({}, "ai"))); } catch (e) { return fail(e); }
}
