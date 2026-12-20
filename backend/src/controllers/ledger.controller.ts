// Feature 9 · Toha. Transport boundary; all financial reads belong to LedgerModel.
import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { UseFilters } from '@nestjs/common';
import { DomainHttpFilter } from '../domain-http.filter';
import { WalletMfaGuard } from '../wallet-mfa.guard';
import { LedgerModel } from '../models/ledger.model';
import { ledgerQuery, recordId } from './ledger-query';
@Controller('ledger')
@UseFilters(DomainHttpFilter)
@UseGuards(AuthGuard, WalletMfaGuard)
export class LedgerController {
  constructor(private readonly ledgerModel: LedgerModel) {}
  @Get()
  @Header('Cache-Control', 'private, no-store')
  getLedger(
    @Req() req: { user: { id: string } },
    @Query() query: Record<string, unknown> = {},
  ) {
    return this.ledgerModel.readPage(req.user.id, ledgerQuery(query));
  }
  @Get(':recordId')
  @Header('Cache-Control', 'private, no-store')
  getRecord(
    @Req() req: { user: { id: string } },
    @Param('recordId') id: string,
    @Query() query: Record<string, unknown> = {},
  ) {
    if (Object.keys(query).length) ledgerQuery({ unsupported: 'true' });
    return this.ledgerModel.readRecord(req.user.id, recordId(id));
  }
}
