export type AiProvider = "anthropic" | "openai" | "compatible";
export type Hex = `0x${string}`;

export type StoredConnections = {
  ai?: { provider: AiProvider; model: string; baseUrl?: string; key: string; hint: string; at: number };
  github?: { login: string; avatar: string; token: string; via: "oauth" | "token"; at: number };
  vercel?: { user: string; teamId?: string; teamName?: string; token: string; via: "oauth" | "token"; at: number };
};

export type PublicConnections = {
  ai?: { provider: AiProvider; model: string; baseUrl?: string; hint: string };
  github?: { login: string; avatar: string; via: string };
  vercel?: { user: string; team?: string; via: string };
  oauth: { github: boolean; vercel: boolean };
};

export type ChatMsg = { role: "user" | "assistant"; content: string; kind?: "text" | "ideas" | "build"; ideas?: Idea[] };
export type Idea = { title: string; summary: string; style: string };

export type TokenInfo = {
  chainId: number;
  address: Hex;
  pair: Hex;
  owner: Hex;
  router: Hex;
  factory: Hex;
  dex: string;
  block: string;
  txHash: Hex;
  supply: string;
  startPrice: number; // native per token at launch
  launchedAt: number;
};

export type Project = {
  id: string;
  name: string;
  ticker: string;
  createdAt: number;
  updatedAt: number;
  chat: ChatMsg[];
  html?: string;
  image?: string; // small PNG data URL, published as logo.png
  repo?: { full: string; branch: string; url: string };
  vercel?: { projectId: string; projectName: string; url: string; deploymentId?: string; gitLinked?: boolean };
  domain?: string;
  token?: TokenInfo;
};

export type PlatformContracts = Record<string, { factory: Hex; locker: Hex; at: number }>;

export type DomainContact = {
  firstName: string; lastName: string; email: string; phone: string;
  address1: string; city: string; state: string; zip: string; country: string;
};
