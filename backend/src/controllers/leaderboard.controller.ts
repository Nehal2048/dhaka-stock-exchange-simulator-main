// Feature 16: Leaderboard · Owner: Toha · Sprint 4
import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { LeaderboardModel } from '../models/leaderboard.model';

const SORTS = ['returnPct', 'totalPnl', 'portfolioValue'];

@Controller('leaderboard')
@UseGuards(AuthGuard)
export class LeaderboardController {
  constructor(private readonly leaderboardModel: LeaderboardModel) {}

  // GET /api/leaderboard?sort=returnPct&limit=50
  @Get()
  get(
    @Req() req: any,
    @Query('sort') sort = 'returnPct',
    @Query('limit') limit = '50',
  ) {
    return this.leaderboardModel.getLeaderboard(
      req.user.id,
      SORTS.includes(sort) ? sort : 'returnPct',
      Math.min(Math.max(Number(limit) || 50, 1), 200),
    );
  }
}
