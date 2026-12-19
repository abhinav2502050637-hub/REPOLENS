import type { Citation } from "./api";

export interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  error?: string;
  createdAt: string;
}

export interface CodeSelection {
  path: string;
  startLine?: number;
  endLine?: number;
  reason?: string;
  nonce: number;
}
