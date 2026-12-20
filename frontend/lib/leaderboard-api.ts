import { ApiError } from "./api";
import { profileRequest } from "./profile-api";

export type LeaderboardSort = "returnPct" | "totalPnl" | "portfolioValue";

export interface LeaderboardEntry {
  rank: number;
  name: string;
  returnPct: number | null;
  totalPnl: number | null;
  portfolioValue: number;
  isMe: boolean;
}

export interface Leaderboard {
  sortedBy: LeaderboardSort;
  status: "ready" | "unavailable";
  dataQuality: "complete" | "realizedPnlTruncated";
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  meStatus: "ranked" | "ineligible" | "unranked";
  updatedAt: string;
}

export const leaderboardLimit = 50;

export const leaderboardApi = {
  async get(sort: LeaderboardSort, signal: AbortSignal): Promise<Leaderboard> {
    const query = new URLSearchParams({ sort, limit: String(leaderboardLimit) });
    const result = await profileRequest<Leaderboard>(`/leaderboard?${query}`, undefined, "GET", signal);
    if (result?.sortedBy !== sort || !Array.isArray(result.entries)) {
      throw new ApiError("Invalid leaderboard response", 502);
    }
    return result;
  },
};
