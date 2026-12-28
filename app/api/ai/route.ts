import { NextRequest } from "next/server";
import { aiAuth } from "@/lib/connections";
import { complete, extractHtml, parseJson, stream } from "@/lib/ai";
import { BUILD_SYSTEM, CHAT_SYSTEM, EDIT_SYSTEM, IDEAS_SYSTEM, historyText } from "@/lib/prompts";
import { getProject, saveProject } from "@/lib/projects";
import { fail, ok } from "@/lib/http";
import type { Idea } from "@/lib/types";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

// task: "ideas" -> 3 directions (JSON) | "build" -> streams a full HTML page | "edit" -> streams the edited page | "chat" -> short answer
export async function POST(req: NextRequest) {
  try {
    const { projectId, task, message, idea } = await req.json();
    const ai = await aiAuth();
    const p = await getProject(projectId);
    const text = String(message ?? "").slice(0, 6000);

    if (task === "ideas") {
      if (text) p.chat.push({ role: "user", content: text });
      const brief = `${historyText(p.chat)}\n\nCurrent name: ${p.name || "(none)"}. Ticker: ${p.ticker || "(none)"}.`;
      const out = parseJson<{ name?: string; ticker?: string; ideas: Idea[] }>(await complete(ai, IDEAS_SYSTEM, [{ role: "user", content: brief }], 1500));
      if (!p.name && out.name) p.name = out.name.slice(0, 40);
      if (!p.ticker && out.ticker) p.ticker = out.ticker.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
      const ideas = (out.ideas ?? []).slice(0, 3);
      p.chat.push({ role: "assistant", content: "Three directions. Pick one, or keep writing.", kind: "ideas", ideas });
      return ok(await saveProject(p));
    }

    if (task === "chat") {
      p.chat.push({ role: "user", content: text });
      const answer = await complete(ai, CHAT_SYSTEM, [{ role: "user", content: historyText(p.chat) }], 800);
      p.chat.push({ role: "assistant", content: answer });
      return ok(await saveProject(p));
    }

    if (task !== "build" && task !== "edit") throw new Error("Unknown task");
    if (task === "edit" && !p.html) throw new Error("Build the website first");
    let system: string, user: string;
    if (task === "build") {
      const pick = idea as Idea | undefined;
      system = BUILD_SYSTEM;
      user = `Token: ${p.name || "(choose a name)"} ($${p.ticker || "TICKER"}).\nBrief from the conversation:\n${historyText(p.chat)}\n\n${pick ? `Chosen direction: ${pick.title}. ${pick.summary} Style: ${pick.style}` : ""}\n\nBuild the page now.`;
      p.chat.push({ role: "user", content: pick ? `Build it with “${pick.title}”.` : "Build the website." });
    } else {
      system = EDIT_SYSTEM;
      user = `Current page:\n\`\`\`html\n${p.html}\n\`\`\`\n\nChange requested: ${text}`;
      p.chat.push({ role: "user", content: text });
    }
    await saveProject(p);

    const enc = new TextEncoder();
    const body = new ReadableStream({
      async start(ctrl) {
        let all = "";
        try {
          for await (const d of stream(ai, system, [{ role: "user", content: user }], 32000)) {
            all += d;
            ctrl.enqueue(enc.encode(d));
          }
          const html = extractHtml(all);
          if (!/<html[\s>]/i.test(html)) throw new Error("The model did not return a full HTML page. Try again.");
          const fresh = await getProject(projectId);
          fresh.html = html;
          fresh.chat.push({ role: "assistant", content: task === "build" ? "Done. The preview is on the right — ask for any change here." : "Updated.", kind: "build" });
          await saveProject(fresh);
          ctrl.enqueue(enc.encode("\n\u0000DONE"));
        } catch (e) {
          ctrl.enqueue(enc.encode(`\n\u0000ERROR${e instanceof Error ? e.message : String(e)}`));
        }
        ctrl.close();
      },
    });
    return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
  } catch (e) { return fail(e); }
}
