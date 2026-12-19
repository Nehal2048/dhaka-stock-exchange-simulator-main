import {
  BadRequestException, Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe,
  Patch, Post, Put, Query, Req, UseGuards,
} from '@nestjs/common';
import {
  IsBoolean, IsIn, IsISO8601, IsNumber, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { AuthGuard } from '../auth.guard';
import { UseFilters } from '@nestjs/common';
import { DomainHttpFilter } from '../domain-http.filter';
import { AdminModel, type ModerationAction } from '../models/admin.model';
import { Roles, RolesGuard } from '../roles.guard';
import type { AuthenticatedPrincipal } from '../models/user/account.types';

const trim = ({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value;
const provided = (_: object, value: unknown) => value !== undefined;
const noStore = () => Header('Cache-Control', 'private, no-store');
type AdminRequest = { user: AuthenticatedPrincipal; body: Record<string, unknown> };

function rejectUnknownFields(request: AdminRequest, fields: string[]) {
  if (Object.keys(request.body ?? {}).some((key) => !fields.includes(key))) {
    throw new BadRequestException('Unexpected administrative request field');
  }
}

class ReasonBody {
  @Transform(trim) @IsString() @Matches(/\S/) @MaxLength(500)
  reason: string;

  @ValidateIf(provided) @IsUUID()
  requestId?: string;
}

class UpdateUserBody extends ReasonBody {
  @IsBoolean()
  suspended: boolean;
}

class ModerationBody extends ReasonBody {
  @IsIn(['ban', 'unban', 'timeout', 'restore_account', 'remove_timeout', 'restrict_comments', 'restore_comments'])
  action: ModerationAction;

  @ValidateIf(provided) @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/)
  expiresAt?: string;
}

class SettingsBody {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(1000) @Max(100_000_000)
  startingCapital: number;

  @ValidateIf(provided) @Transform(trim) @IsString() @Matches(/\S/) @MaxLength(500)
  reason?: string;

  @ValidateIf(provided) @IsUUID()
  requestId?: string;
}

@Controller('admin')
@UseFilters(DomainHttpFilter)
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminController {
  constructor(private readonly adminModel: AdminModel) {}

  @Get('overview')
  @noStore()
  overview(@Req() request: AdminRequest) {
    return this.adminModel.getOverview(request.user.id);
  }

  @Get('users')
  @noStore()
  users(@Req() request: AdminRequest, @Query('q') query: unknown,
        @Query('limit') rawLimit: unknown, @Query('cursor') cursor: unknown, @Query('status') status: unknown) {
    if ((query !== undefined && (typeof query !== 'string' ||
         query.trim().length > 100 || /[\u0000-\u001f\u007f]/.test(query))) ||
        (rawLimit !== undefined && (typeof rawLimit !== 'string' ||
         !/^(?:[1-9][0-9]?|100)$/.test(rawLimit))) ||
        (cursor !== undefined && typeof cursor !== 'string') ||
        (status !== undefined && status !== 'active' && status !== 'banned' && status !== 'timedOut')) {
      throw new BadRequestException('Invalid user list filters');
    }
    return this.adminModel.findUsers(request.user.id, (query as string | undefined)?.trim() ?? '',
      rawLimit === undefined ? 25 : Number(rawLimit), cursor as string | undefined, status);
  }

  @Get('users/:id')
  @noStore()
  user(@Req() request: AdminRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.adminModel.getUser(request.user.id, id);
  }

  @Get('audit')
  @noStore()
  audit(@Req() request: AdminRequest, @Query('limit') limit: unknown, @Query('cursor') cursor: unknown) {
    if ((limit !== undefined && (typeof limit !== 'string' || !/^(?:[1-9][0-9]?|100)$/.test(limit))) ||
        (cursor !== undefined && (typeof cursor !== 'string' || !/^[1-9][0-9]{0,18}$/.test(cursor) ||
          BigInt(cursor) > 9223372036854775807n))) {
      throw new BadRequestException('Invalid audit page filters');
    }
    return this.adminModel.getAudit(request.user.id, limit === undefined ? 25 : Number(limit),
      cursor as string | undefined);
  }

  @Patch('users/:id')
  @noStore()
  updateUser(@Req() request: AdminRequest, @Param('id', ParseUUIDPipe) id: string,
             @Body() body: UpdateUserBody) {
    rejectUnknownFields(request, ['suspended', 'reason', 'requestId']);
    return this.adminModel.updateUser(request.user.id, id, {
      action: body.suspended ? 'ban' : 'unban',
      reason: body.reason, requestId: body.requestId,
    });
  }

  @Post('users/:id/moderation')
  @HttpCode(200)
  @noStore()
  moderate(@Req() request: AdminRequest, @Param('id', ParseUUIDPipe) id: string,
           @Body() body: ModerationBody) {
    rejectUnknownFields(request, ['action', 'reason', 'requestId', 'expiresAt']);
    if (body.action === 'timeout' ? !(Date.parse(body.expiresAt ?? '') > Date.now()) : body.expiresAt !== undefined) {
      throw new BadRequestException('Only timeouts require a future UTC expiration');
    }
    return this.adminModel.updateUser(request.user.id, id, body);
  }

  @Get('settings')
  @noStore()
  settings(@Req() request: AdminRequest) {
    return this.adminModel.getSettings(request.user.id);
  }

  @Put('settings')
  @noStore()
  updateSettings(@Req() request: AdminRequest, @Body() body: SettingsBody) {
    rejectUnknownFields(request, ['startingCapital', 'reason', 'requestId']);
    return this.adminModel.updateSettings(request.user.id, body);
  }
}
