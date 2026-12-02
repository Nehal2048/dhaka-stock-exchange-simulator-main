// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsBoolean, Matches } from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { MarketSyncModel } from '../models/market-sync.model';
import { Roles, RolesGuard } from '../roles.guard';

export class SyncScheduleBody {
  @IsBoolean() enabled: boolean;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) runAt: string; // 'HH:MM'
}

// Admins only. RolesGuard also requires the admin's authenticator (see roles.guard.ts).
@Controller('admin/sync')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminSyncController {
  constructor(private readonly marketSyncModel: MarketSyncModel) {}

  // GET /api/admin/sync -> last success, schedule, and recent runs with their errors
  @Get()
  @Header('Cache-Control', 'private, no-store')
  getStatus() {
    return this.marketSyncModel.getStatus();
  }

  // POST /api/admin/sync -> start a sync now
  @Post()
  run(@Req() req: any) {
    return this.marketSyncModel.run('manual', req.user.id);
  }

  // PUT /api/admin/sync/schedule { enabled, runAt }
  @Put('schedule')
  setSchedule(@Req() req: any, @Body() body: SyncScheduleBody) {
    return this.marketSyncModel.setSchedule(
      { enabled: body.enabled, runAt: body.runAt },
      req.user.id,
    );
  }
}
