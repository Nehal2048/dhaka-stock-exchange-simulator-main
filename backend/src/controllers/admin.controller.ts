// Feature 17: Admin Dashboard and User Management · Owner: Toha · Sprint 4
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { AdminModel } from '../models/admin.model';
import { Roles, RolesGuard } from '../roles.guard';

export class UpdateUserBody {
  @IsOptional() @IsIn(['user', 'admin']) role?: string;
  @IsOptional() @IsBoolean() suspended?: boolean;
}

export class SettingsBody {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1000)
  @Max(100_000_000)
  startingCapital: number;
}

// Admins only. RolesGuard also requires the admin's authenticator (see roles.guard.ts).
// The market data sync (Feature 7) has its own routes under /api/admin/sync.
@Controller('admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(private readonly adminModel: AdminModel) {}

  // GET /api/admin/overview -> numbers for the top of the dashboard
  @Get('overview')
  @Header('Cache-Control', 'private, no-store')
  overview() {
    return this.adminModel.getOverview();
  }

  // GET /api/admin/users?q=rahim
  @Get('users')
  @Header('Cache-Control', 'private, no-store')
  users(@Query('q') q?: string) {
    return this.adminModel.findUsers(q);
  }

  // PATCH /api/admin/users/<id> { role?, suspended? }
  @Patch('users/:id')
  updateUser(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateUserBody,
  ) {
    return this.adminModel.updateUser(req.user.id, id, body);
  }

  // GET /api/admin/settings -> { startingCapital }
  @Get('settings')
  settings() {
    return this.adminModel.getSettings();
  }

  // PUT /api/admin/settings { startingCapital }
  @Put('settings')
  updateSettings(@Req() req: any, @Body() body: SettingsBody) {
    return this.adminModel.updateSettings(req.user.id, {
      startingCapital: body.startingCapital,
    });
  }
}
