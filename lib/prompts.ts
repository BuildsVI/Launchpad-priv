import type { ChatMsg } from "./types";

const TOKEN_HOOKS = `The page MUST include these hooks so Launchpad can fill in live token data after launch:
- an element with data-token="address" showing the contract address (use the text "Coming soon" as placeholder)
- an element with data-token="chain" showing the chain name
- every "Buy" button is an <a> with data-token-href="buy" (href="#")
- a "Chart" link <a data-token-href="chart" href="#">
Do not invent a contract address, price, market cap, holder count, partnerships or promises of returns.`;

export const IDEAS_SYSTEM = `You are a senior brand and web designer who designs landing pages for crypto token launches.
From the user's description, propose exactly 3 clearly different design directions for the token website.
Reply with JSON only: {"name": "token name", "ticker": "TICKER", "ideas": [{"title": "2-3 words", "summary": "one sentence on layout and mood", "style": "palette + typography + imagery, one sentence"}]}.
If the user gave a name or ticker, keep them. Otherwise invent a short fitting name and a 3-6 letter ticker.`;

export const BUILD_SYSTEM = `You are an expert front-end designer. You build one complete, production-quality landing page for a crypto token.
Rules:
- Output ONE self-contained HTML document inside a single \`\`\`html code block. Inline all CSS and JS. You may load Google Fonts. No other external files, no frameworks, no images from other sites (draw with CSS or inline SVG).
- Responsive from 360px to 1440px, accessible (semantic HTML, contrast, alt text, focus states), fast.
- Sections: header, hero, token facts (supply, chain, contract), how to buy (3 steps), FAQ (short), footer with "Not financial advice".
- ${TOKEN_HOOKS}
- No lorem ipsum. Write real, concise copy that fits the brief.`;

export const EDIT_SYSTEM = `You edit an existing single-file HTML landing page for a crypto token.
Apply the user's requested change and keep everything else as it is, including every data-token and data-token-href hook.
Reply with the COMPLETE updated HTML document inside a single \`\`\`html code block, nothing else.`;

export const CHAT_SYSTEM = `You are the assistant inside Launchpad, a private studio for designing token websites and launching tokens.
Answer briefly and concretely. If the user asks for a change to the website, tell them to type it in the chat while the preview is open.`;

export function historyText(chat: ChatMsg[]): string {
  return chat
    .filter((m) => m.kind !== "build")
    .slice(-12)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");
}
