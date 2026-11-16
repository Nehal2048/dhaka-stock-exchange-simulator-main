// Feature 9: Transaction History and Ledger · Owner: Toha · Sprint 2
// UML: Wallet *-- WalletTransaction (cash movements) + Order (share movements: executed
// buys/sells with price and commission). No new table: the ledger combines the two.
// PLACEHOLDER: replace the "not implemented" body.
import {
  Controller,
  Get,
  Header,
  NotImplementedException,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth.guard';
import { TradeModel } from '../models/trade.model';
import { WalletModel } from '../models/wallet.model';
import { WalletMfaGuard } from '../wallet-mfa.guard';

// One line of the combined ledger (what the frontend receives).
export interface LedgerEntry {
  date: string;
  kind: 'cash' | 'shares';
  // cash: initial_capital | deposit | withdrawal | buy | sell
  // shares: buy | sell
  type: string;
  symbol: string | null;
  quantity: string | null; // shares in (+) or out (−)
  amount: string | null; // cash in (+) or out (−)
  fee: string | null; // commission on share movements
  balanceAfter: string | null; // cash balance after a cash movement
  reference: string; // wallet reference id or order id
  note: string | null;
}

@Controller('ledger')
@UseGuards(AuthGuard, WalletMfaGuard)
export class LedgerController {
  constructor(
    private readonly walletModel: WalletModel,
    private readonly tradeModel: TradeModel,
  ) {}

  // GET /api/ledger?kind=cash|shares&symbol=GP&from=2026-01-01&to=2026-12-31
  // TODO: walletModel.getCashHistory(userId) + tradeModel.findTrades(userId), mapped to
  // LedgerEntry, merged newest first and filtered by the query parameters.
  @Get()
  @Header('Cache-Control', 'private, no-store')
  getLedger(
    @Req() req: any,
    @Query('kind') kind?: 'cash' | 'shares',
    @Query('symbol') symbol?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<LedgerEntry[]> {
    throw new NotImplementedException(
      'The ledger is not built yet (Feature 9)',
    );
  }
}
