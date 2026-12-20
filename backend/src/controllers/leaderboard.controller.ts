import { BadRequestException, Controller, Get, Header, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { UseFilters } from '@nestjs/common';
import { DomainHttpFilter } from '../domain-http.filter';
import { LEADERBOARD_SORTS, LeaderboardModel, type LeaderboardSort } from '../models/leaderboard.model';

@Controller('leaderboard')
@UseFilters(DomainHttpFilter)
@UseGuards(AuthGuard)
export class LeaderboardController {
  constructor(private readonly leaderboardModel: LeaderboardModel) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  get(
    @Req() req: { user: { id: string } },
    @Query('sort') sort: unknown = 'returnPct',
    @Query('limit') limit: unknown = '50',
  ) {
    if (!LEADERBOARD_SORTS.includes(sort as LeaderboardSort)) {
      throw new BadRequestException('Invalid leaderboard sort');
    }
    if (typeof limit !== 'string' || !/^(?:[1-9][0-9]?|1[0-9]{2}|200)$/.test(limit)) {
      throw new BadRequestException('Invalid leaderboard limit');
    }
    return this.leaderboardModel.getLeaderboard(req.user.id, sort as LeaderboardSort, Number(limit));
  }
}
