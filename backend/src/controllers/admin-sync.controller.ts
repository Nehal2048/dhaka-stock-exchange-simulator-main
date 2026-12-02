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
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { MarketSyncModel, SYNC_PARTS } from '../models/market-sync.model';
import { Roles, RolesGuard } from '../roles.guard';

export class RunSyncBody {
  // Any of 'market', 'companies', 'announcements', 'news'
  @IsArray() @ArrayNotEmpty() @IsIn(SYNC_PARTS, { each: true }) parts: string[];
  // DSE trading codes to add to the app, e.g. ['BXPHARMA', 'AL-HAJTEX']. Codes DSE doesn't
  // list as a company are skipped, not rejected.
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  addSymbols?: string[];
}

export class SyncScheduleBody {
  @IsBoolean() enabled: boolean;
  // Dhaka times, e.g. ['10:00', '11:00', ..., '15:00']
  @IsArray()
  @ArrayMaxSize(24)
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { each: true })
  times: string[];
}

// Admins only. RolesGuard also requires the admin's authenticator (see roles.guard.ts).
@Controller('admin/sync')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminSyncController {
  constructor(private readonly marketSyncModel: MarketSyncModel) {}

  // GET /api/admin/sync -> last success, schedule, and recent runs with their problems
  @Get()
  @Header('Cache-Control', 'private, no-store')
  getStatus() {
    return this.marketSyncModel.getStatus();
  }

  // POST /api/admin/sync { parts, addSymbols? } -> starts a sync, answers at once
  @Post()
  run(@Req() req: any, @Body() body: RunSyncBody) {
    return this.marketSyncModel.run(
      'manual',
      req.user.id,
      [...new Set(body.parts)],
      [...new Set((body.addSymbols ?? []).map((s) => s.trim().toUpperCase()))],
    );
  }

  // PUT /api/admin/sync/schedule { enabled, times }
  @Put('schedule')
  setSchedule(@Req() req: any, @Body() body: SyncScheduleBody) {
    return this.marketSyncModel.setSchedule(
      { enabled: body.enabled, times: body.times },
      req.user.id,
    );
  }
}
