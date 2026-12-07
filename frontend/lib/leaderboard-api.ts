// Feature 16: Leaderboard · Owner: Toha · Sprint 4
// Backend: backend/src/controllers/leaderboard.controller.ts (UML LeaderboardEntry)
import { request } from "./api";

export type LeaderboardSort = "returnPct" | "totalPnl" | "portfolioValue";

export interface LeaderboardEntry {
  rank: number;
  name: string;
  returnPct: number;
  totalPnl: number;
  portfolioValue: number;
  isMe: boolean;
}

export interface Leaderboard {
  sortedBy: LeaderboardSort;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null; // your row, even outside the top list
  updatedAt: string;
}

export const leaderboardApi = {
  get: (sort: LeaderboardSort = "returnPct", limit = 50) =>
    request<Leaderboard>(`/leaderboard?sort=${sort}&limit=${limit}`),
};
