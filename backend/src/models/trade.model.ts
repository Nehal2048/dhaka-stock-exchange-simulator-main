import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { supabase } from '../config';
import { WalletModel } from './wallet.model';

// Feature 6: Virtual Buy and Sell Trading · Owner: Nehal
// Settlement happens in one database function, public.execute_trade
// (backend/proposals/owner-review/04_trading_settlement.up.sql): it prices the trade
// from the latest daily quote, moves wallet cash, updates holdings and records the
// trade together, so a failure can never take cash without delivering shares.

// Simulated broker commission charged on every buy and sell (0.4% of the trade value).
export const COMMISSION_RATE = '0.004';

// Amounts are exact decimal strings, as in the wallet (never JS floating point).
export interface TradeResult {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  quantity: string;
  price: string;
  fee: string;
  total: string;
  realizedPnl: string | null;
  createdAt: string;
  idempotencyKey: string;
  balanceAfter: string;
  cashReferenceId: string;
}

export interface Trade {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  quantity: string;
  price: string;
  fee: string;
  total: string;
  realizedPnl: string | null;
  createdAt: string;
}

export interface Holding {
  symbol: string;
  name: string | null;
  quantity: string;
  saleableQuantity: string;
  averageCost: string;
  lastPrice: string | null;
}

// What the trade panel needs before the user places an order.
export interface TradeQuote {
  symbol: string;
  price: string;
  sessionDate: string;
  commissionRate: string;
  availableBalance: string;
  holding: Holding | null;
}

@Injectable()
export class TradeModel {
  constructor(private readonly walletModel: WalletModel) {}

  async getQuote(userId: string, symbol: string): Promise<TradeQuote> {
    const code = symbol.toUpperCase();
    const { data, error } = await supabase()
      .from('daily_quotes')
      .select('ltp::text,session_date')
      .eq('symbol', code)
      .order('session_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error)
      throw new ServiceUnavailableException(
        'Prices are temporarily unavailable',
      );
    if (!data) throw new NotFoundException(`No price available for ${code}`);
    const [wallet, holdings] = await Promise.all([
      this.walletModel.getWallet(userId),
      this.findHoldings(userId, code),
    ]);
    return {
      symbol: code,
      price: data.ltp,
      sessionDate: data.session_date,
      commissionRate: COMMISSION_RATE,
      availableBalance: wallet.availableBalance,
      holding: holdings[0] ?? null,
    };
  }

  buy(
    userId: string,
    symbol: string,
    quantity: number,
    idempotencyKey: string,
  ) {
    return this.execute(userId, symbol, 'buy', quantity, idempotencyKey);
  }

  sell(
    userId: string,
    symbol: string,
    quantity: number,
    idempotencyKey: string,
  ) {
    return this.execute(userId, symbol, 'sell', quantity, idempotencyKey);
  }

  // Newest first; optionally only one company.
  async findTrades(userId: string, symbol?: string): Promise<Trade[]> {
    let query = supabase()
      .from('trades')
      .select(
        'id::text,symbol,side,quantity::text,price::text,fee::text,total::text,realized_pnl::text,created_at',
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(200);
    if (symbol) query = query.eq('symbol', symbol.toUpperCase());
    const { data, error } = await query;
    if (error || !data)
      throw new ServiceUnavailableException(
        'Trade history is temporarily unavailable',
      );
    return data.map((row) => ({
      id: row.id,
      symbol: row.symbol,
      side: row.side,
      quantity: row.quantity,
      price: row.price,
      fee: row.fee,
      total: row.total,
      realizedPnl: row.realized_pnl,
      createdAt: row.created_at,
    }));
  }

  // Shares the user owns, with each company's name and latest price.
  async findHoldings(userId: string, symbol?: string, verifySource = false): Promise<Holding[]> {
    let query = supabase()
      .from('holdings')
      .select(
        'symbol,quantity::text,saleable_quantity::text,average_cost::text',
        verifySource ? { count: 'exact' } : undefined,
      )
      .eq('user_id', userId)
      .order('symbol');
    if (symbol) query = query.eq('symbol', symbol);
    const { data, error, count } = await query;
    if (error || !data || (verifySource && count !== data.length))
      throw new ServiceUnavailableException(
        'Holdings are temporarily unavailable',
      );
    if (data.length === 0) return [];

    const { data: quotes, error: quoteError, count: quoteCount } = await supabase()
      .from('company_latest_quotes')
      .select('symbol,name,ltp::text', verifySource ? { count: 'exact' } : undefined)
      .in(
        'symbol',
        data.map((h) => h.symbol),
      );
    if (verifySource && (quoteError || !quotes || quoteCount !== quotes.length)) {
      throw new ServiceUnavailableException('Quotes are temporarily unavailable');
    }
    const latest = new Map((quotes ?? []).map((q) => [q.symbol, q]));
    return data.map((h) => ({
      symbol: h.symbol,
      name: latest.get(h.symbol)?.name ?? null,
      quantity: h.quantity,
      saleableQuantity: h.saleable_quantity,
      averageCost: h.average_cost,
      lastPrice: latest.get(h.symbol)?.ltp ?? null,
    }));
  }

  private async execute(
    userId: string,
    symbol: string,
    side: 'buy' | 'sell',
    quantity: number,
    idempotencyKey: string,
  ): Promise<TradeResult> {
    let result;
    try {
      result = await supabase()
        .rpc('execute_trade', {
          p_user_id: userId,
          p_symbol: symbol,
          p_side: side,
          p_quantity: quantity,
          p_fee_rate: COMMISSION_RATE,
          p_idempotency_key: idempotencyKey,
        })
        .abortSignal(AbortSignal.timeout(15000));
    } catch {
      throw unconfirmed();
    }
    const { data, error } = result;
    if (error) {
      if (error.code === '23514') throw new BadRequestException(error.message);
      if (error.code === 'P0002') throw new NotFoundException(error.message);
      if (error.code === '22023') {
        if (error.message.includes('reused'))
          throw new ConflictException(error.message);
        throw new BadRequestException(error.message);
      }
      throw unconfirmed();
    }
    // Never report success for a result that doesn't match the request.
    if (
      !data ||
      data.side !== side ||
      data.symbol !== symbol.toUpperCase() ||
      data.quantity !== String(quantity) ||
      data.idempotencyKey !== idempotencyKey
    ) {
      throw unconfirmed();
    }
    return data as TradeResult;
  }
}

function unconfirmed() {
  return new ServiceUnavailableException(
    'Trade outcome is unconfirmed. Retry the same order; it will not be placed twice.',
  );
}
