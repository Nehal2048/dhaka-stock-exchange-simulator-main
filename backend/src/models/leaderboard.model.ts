// Feature 16: Leaderboard · Owner: Toha · Sprint 4
// UML: LeaderboardEntry (LeaderboardEntry --> User : rank, LeaderboardEntry ..> Portfolio)
// No new table: each user's figures come from PortfolioModel.getPortfolio (Feature 8),
// so the leaderboard always matches what users see on their Portfolio page. Call it,
// don't copy it.
// PLACEHOLDER: replace the "not implemented" body.
import { Injectable, NotImplementedException } from '@nestjs/common';

// One row of the leaderboard.
export interface LeaderboardEntry {
  rank: number; // UML rank
  name: string; // profiles.name (never the email)
  returnPct: number; // UML returnPct: Portfolio returnPct()
  totalPnl: number; // UML totalPnl: realized + unrealized
  portfolioValue: number; // UML portfolioValue: Portfolio totalEquity()
  isMe: boolean; // highlight the viewer's own row
}

export interface Leaderboard {
  sortedBy: string; // 'returnPct', 'totalPnl' or 'portfolioValue'
  entries: LeaderboardEntry[]; // top `limit`, best first
  me: LeaderboardEntry | null; // the viewer's row, even when outside the top `limit`
  updatedAt: string; // when these figures were worked out
}

@Injectable()
export class LeaderboardModel {
  // TODO: rank every user who has traded at least once by `sortBy`.
  // Admins and suspended users (Feature 17) are left out.
  async getLeaderboard(
    viewerId: string,
    sortBy: string,
    limit: number,
  ): Promise<Leaderboard> {
    throw new NotImplementedException(
      'Leaderboard is not built yet (Feature 16)',
    );
  }
}
