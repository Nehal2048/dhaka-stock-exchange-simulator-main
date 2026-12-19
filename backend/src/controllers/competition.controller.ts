import {
  BadRequestException, Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Post,
  Query, Req, UseGuards,
} from '@nestjs/common';
import { IsISO8601, IsString, Matches, MaxLength } from 'class-validator';
import { AuthGuard } from '../auth.guard';
import { UseFilters } from '@nestjs/common';
import { DomainHttpFilter } from '../domain-http.filter';
import { Roles, RolesGuard } from '../roles.guard';
import { CompetitionModel, type CompetitionStatus } from '../models/competition.model';

type Request = { user: { id: string } };
const states = new Set(['upcoming', 'active', 'completed', 'cancelled']);
const noStore = () => Header('Cache-Control', 'private, no-store');

function listing(status: unknown, limit: unknown, offset: unknown): [CompetitionStatus | null, number, number] {
  if ((status !== undefined && (typeof status !== 'string' || !states.has(status))) ||
      (limit !== undefined && (typeof limit !== 'string' || !/^(?:[1-9][0-9]?|100)$/.test(limit))) ||
      (offset !== undefined && (typeof offset !== 'string' || !/^(?:0|[1-9][0-9]{0,3}|10000)$/.test(offset)))) {
    throw new BadRequestException('Invalid competition filters');
  }
  return [(status as CompetitionStatus | undefined) ?? null, Number(limit ?? 25), Number(offset ?? 0)];
}

const utc = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/;

class CompetitionBody {
  @IsString() @Matches(/\S/) @MaxLength(100)
  name: string;

  @IsString() @Matches(/\S/) @MaxLength(2000)
  rules: string;

  @IsISO8601({ strict: true, strictSeparator: true }) @Matches(utc)
  startsAt: string;

  @IsISO8601({ strict: true, strictSeparator: true }) @Matches(utc)
  endsAt: string;
}

class CancelBody {
  @IsString() @Matches(/\S/) @MaxLength(500)
  reason: string;
}

@Controller('admin/competitions')
@UseFilters(DomainHttpFilter)
@UseGuards(AuthGuard, RolesGuard)
@Roles('admin')
export class AdminCompetitionController {
  constructor(private readonly model: CompetitionModel) {}

  @Get() @noStore()
  list(@Req() req: Request, @Query('status') status: unknown,
       @Query('limit') limit: unknown, @Query('offset') offset: unknown) {
    return this.model.list(req.user.id, true, ...listing(status, limit, offset));
  }

  @Get(':id') @noStore()
  details(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.model.details(req.user.id, true, id);
  }

  @Post() @noStore()
  create(@Req() req: Request, @Body() body: CompetitionBody) {
    return this.model.change(req.user.id, 'create', null, body);
  }

  @Patch(':id') @noStore()
  edit(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: CompetitionBody) {
    return this.model.change(req.user.id, 'edit', id, body);
  }

  @Post(':id/start') @noStore()
  start(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.model.change(req.user.id, 'start', id);
  }

  @Post(':id/end') @noStore()
  end(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.model.change(req.user.id, 'end', id);
  }

  @Post(':id/cancel') @noStore()
  cancel(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string, @Body() body: CancelBody) {
    return this.model.change(req.user.id, 'cancel', id, undefined, body.reason);
  }
}

@Controller('competitions')
@UseFilters(DomainHttpFilter)
@UseGuards(AuthGuard)
export class CompetitionController {
  constructor(private readonly model: CompetitionModel) {}

  @Get() @noStore()
  list(@Req() req: Request, @Query('status') status: unknown,
       @Query('limit') limit: unknown, @Query('offset') offset: unknown) {
    return this.model.list(req.user.id, false, ...listing(status, limit, offset));
  }

  @Get(':id') @noStore()
  details(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.model.details(req.user.id, false, id);
  }

  @Post(':id/join') @noStore()
  join(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.model.change(req.user.id, 'join', id);
  }

  @Post(':id/leave') @noStore()
  leave(@Req() req: Request, @Param('id', ParseUUIDPipe) id: string) {
    return this.model.change(req.user.id, 'leave', id);
  }
}
