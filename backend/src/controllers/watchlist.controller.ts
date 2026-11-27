// Feature 12: Personal Watchlist · Owner: Jubair
import {
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { WatchlistModel } from '../models/watchlist.model';

interface AuthRequest {
  user: { id: string };
}

@Controller('watchlist')
@UseGuards(AuthGuard)
export class WatchlistController {
  constructor(private readonly watchlistModel: WatchlistModel) {}

  // GET /api/watchlist
  @Get()
  findAll(@Req() req: AuthRequest) {
    return this.watchlistModel.findByUser(req.user.id);
  }

  // GET /api/watchlist/:symbol
  @Get(':symbol')
  check(@Req() req: AuthRequest, @Param('symbol') symbol: string) {
    return this.watchlistModel.isWatched(req.user.id, symbol);
  }

  // POST /api/watchlist/:symbol
  @Post(':symbol')
  add(@Req() req: AuthRequest, @Param('symbol') symbol: string) {
    return this.watchlistModel.add(req.user.id, symbol);
  }

  // DELETE /api/watchlist/:symbol
  @Delete(':symbol')
  remove(@Req() req: AuthRequest, @Param('symbol') symbol: string) {
    return this.watchlistModel.remove(req.user.id, symbol);
  }
}