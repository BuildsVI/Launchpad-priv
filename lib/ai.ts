import "server-only";
import type { AiProvider } from "./types";
import { HOSTS } from "./hosts";

export type AiCreds = { provider: AiProvider; model: string; key: string; baseUrl?: string };
export type Turn = { role: "user" | "assistant"; content: string };

export const DEFAULT_MODELS: Record<AiProvider, string> = {
  anthropic: "claude-sonnet-5-5",
  openai: "gpt-5",
  compatible: "",
};

function openaiBase(c: AiCreds) {
  if (c.provider === "openai") return `${HOSTS.openai}/v1`;
  if (!c.baseUrl) throw new Error("Base URL missing for the OpenAI-compatible provider");
  return c.baseUrl.replace(/\/+$/, "");
}

/** One request, full text back. */
export async function complete(c: AiCreds, system: string, turns: Turn[], maxTokens = 4000): Promise<string> {
  if (c.provider === "anthropic") {
    const r = await fetch(`${HOSTS.anthropic}/v1/messages`, {
      method: "POST",
      headers: { "x-api-key": c.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: c.model, max_tokens: maxTokens, system, messages: turns }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(`Claude: ${j?.error?.message ?? r.status}`);
    return (j.content ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("");
  }
  const r = await fetch(`${openaiBase(c)}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${c.key}`, "content-type": "application/json" },
    body: JSON.stringify({ model: c.model, messages: [{ role: "system", content: system }, ...turns] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${c.provider === "openai" ? "OpenAI" : "Model"}: ${j?.error?.message ?? r.status}`);
  return j.choices?.[0]?.message?.content ?? "";
}

/** Streams text deltas. Works with Anthropic and any OpenAI-compatible endpoint. */
export async function* stream(c: AiCreds, system: string, turns: Turn[], maxTokens = 16000): AsyncGenerator<string> {
  const anthropic = c.provider === "anthropic";
  const r = anthropic
    ? await fetch(`${HOSTS.anthropic}/v1/messages`, {
        method: "POST",
        headers: { "x-api-key": c.key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: c.model, max_tokens: maxTokens, system, messages: turns, stream: true }),
      })
    : await fetch(`${openaiBase(c)}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${c.key}`, "content-type": "application/json" },
        body: JSON.stringify({ model: c.model, stream: true, messages: [{ role: "system", content: system }, ...turns] }),
      });
  if (!r.ok || !r.body) {
    const j = await r.json().catch(() => ({}));
    throw new Error(`AI: ${j?.error?.message ?? r.status}`);
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const j = JSON.parse(data);
        if (anthropic) {
          if (j.type === "content_block_delta" && j.delta?.type === "text_delta") yield j.delta.text;
          if (j.type === "error") throw new Error(j.error?.message ?? "stream error");
        } else {
          const t = j.choices?.[0]?.delta?.content;
          if (t) yield t;
        }
      } catch (e) {
        if (e instanceof Error && e.message !== "Unexpected end of JSON input" && !(e instanceof SyntaxError)) throw e;
      }
    }
  }
}

export function parseJson<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text;
  const s = raw.indexOf("{"), e = raw.lastIndexOf("}");
  if (s < 0 || e <= s) throw new Error("The AI did not return valid JSON. Try again.");
  return JSON.parse(raw.slice(s, e + 1));
}

export function extractHtml(text: string): string {
  const fenced = text.match(/```html\s*([\s\S]*?)(```|$)/i);
  let html = fenced ? fenced[1] : text;
  const s = html.search(/<!doctype html|<html/i);
  if (s > 0) html = html.slice(s);
  const e = html.toLowerCase().lastIndexOf("</html>");
  if (e > 0) html = html.slice(0, e + 7);
  return html.trim();
}
