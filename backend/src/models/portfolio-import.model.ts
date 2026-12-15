// Feature 15: Portfolio Import and Account Initialization · Owner: Nehal · Sprint 4
// UML: PortfolioImport *-- ImportedHolding · Tables: portfolio_imports, imported_holdings
// Flow: upload a broker statement (PDF or photo) -> extract(): the holdings and cash are
// read on our server (statement-reader.ts), or typed in by hand -> the user reviews and
// corrects them -> confirm():
// the holdings are created and the wallet is set to the statement's cash.
// Only for new accounts (no trades or holdings yet). The file itself is never stored.
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { supabase } from '../config';
import { MarketSyncModel, TRADING_CODE } from './market-sync.model';
import { readStatement } from './statement-reader';
import { WalletModel } from './wallet.model';

// One company read from the statement (UML ImportedHolding).
export interface ImportedHolding {
  id: number;
  symbol: string;
  name: string | null; // company name, when the app already tracks it
  quantity: number;
  averageCost: number; // per share, as on the statement (incl. commission)
  totalCost: number; // quantity × averageCost
  known: boolean; // false: not tracked yet; confirm() adds it from DSE
}

// One upload (UML PortfolioImport).
export interface PortfolioImport {
  id: number;
  fileName: string;
  status: string; // 'review', 'confirmed' or 'cancelled'
  cashBalance: number | null; // cash from the statement
  uploadedAt: string;
  confirmedAt: string | null;
  holdings: ImportedHolding[];
  // Only right after upload: what the reader noticed.
  broker?: string | null;
  asOf?: string | null;
  warnings?: string[];
}

// What the import page needs when it opens.
export interface ImportStatus {
  eligible: boolean; // false once the account has traded or already imported
  reason: string | null;
  current: PortfolioImport | null; // the import in review, or the confirmed one
}

interface Row {
  symbol: string;
  quantity: number;
  averageCost: number;
}

@Injectable()
export class PortfolioImportModel {
  constructor(
    private readonly walletModel: WalletModel,
    private readonly marketSyncModel: MarketSyncModel,
  ) {}

  async getStatus(userId: string): Promise<ImportStatus> {
    const db = supabase();
    const { data, error } = await db
      .from('portfolio_imports')
      .select('id,status')
      .eq('user_id', userId)
      .in('status', ['review', 'confirmed'])
      .order('uploaded_at', { ascending: false })
      .limit(5);
    if (error) throw new ServiceUnavailableException('Imports unavailable');
    const current =
      data.find((r) => r.status === 'confirmed') ??
      data.find((r) => r.status === 'review');
    const reason = await this.ineligibleBecause(userId);
    return {
      eligible: reason === null,
      reason,
      current: current ? await this.findOne(userId, current.id) : null,
    };
  }

  // UML extract(): read the statement and save what was found for review.
  async upload(
    userId: string,
    fileName: string,
    mimeType: string,
    file: Buffer,
  ): Promise<PortfolioImport> {
    const reason = await this.ineligibleBecause(userId);
    if (reason) throw new ConflictException(reason);

    // Whatever was (or wasn't) read opens in the review table, where the user can correct
    // it or type the holdings in by hand.
    const statement = await readStatement(file, mimeType);
    const warnings = [...statement.warnings];
    const rows = cleanRows(
      statement.holdings.map((h) => ({
        symbol: h.symbol,
        quantity: h.quantity,
        // Statements round the average to 2 decimals, so derive it from the printed
        // total cost when there is one (then the totals match the statement exactly).
        averageCost:
          h.totalCost && h.quantity
            ? h.totalCost / h.quantity
            : (h.averageCost ?? 0),
      })),
      warnings,
    );
    const id = await this.startReview(userId, fileName, statement.cashBalance);
    await this.saveRows(id, rows);

    return {
      ...(await this.findOne(userId, id)),
      broker: statement.broker,
      asOf: statement.asOf,
      warnings,
    };
  }

  // No file: an empty review table to type the holdings and cash into.
  async startManual(userId: string): Promise<PortfolioImport> {
    const reason = await this.ineligibleBecause(userId);
    if (reason) throw new ConflictException(reason);
    return this.findOne(
      userId,
      await this.startReview(userId, 'Entered by hand', null),
    );
  }

  // A new import in review (an earlier one still in review is replaced).
  private async startReview(
    userId: string,
    fileName: string,
    cash: number | null,
  ): Promise<number> {
    const db = supabase();
    await db
      .from('portfolio_imports')
      .update({ status: 'cancelled' })
      .eq('user_id', userId)
      .eq('status', 'review');
    const { data, error } = await db
      .from('portfolio_imports')
      .insert({
        user_id: userId,
        file_name: fileName.slice(0, 200),
        cash_balance: cash === null ? null : Math.max(0, round(cash, 2)),
      })
      .select('id')
      .single();
    if (error || !data)
      throw new ServiceUnavailableException('Could not save the import');
    return data.id as number;
  }

  async findOne(userId: string, id: number): Promise<PortfolioImport> {
    const db = supabase();
    const { data: imp, error } = await db
      .from('portfolio_imports')
      .select('id,file_name,status,cash_balance,uploaded_at,confirmed_at')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new ServiceUnavailableException('Import unavailable');
    if (!imp) throw new NotFoundException('Import not found');
    const { data: rows, error: e2 } = await db
      .from('imported_holdings')
      .select('id,symbol,quantity,average_cost')
      .eq('import_id', id)
      .order('id');
    if (e2) throw new ServiceUnavailableException('Import unavailable');
    const names = await this.companyNames(rows.map((r) => r.symbol as string));
    return {
      id: imp.id as number,
      fileName: imp.file_name as string,
      status: imp.status as string,
      cashBalance: imp.cash_balance === null ? null : Number(imp.cash_balance),
      uploadedAt: imp.uploaded_at as string,
      confirmedAt: imp.confirmed_at as string | null,
      holdings: rows.map((r) => {
        const quantity = Number(r.quantity);
        const averageCost = Number(r.average_cost);
        return {
          id: r.id as number,
          symbol: r.symbol as string,
          name: names.get(r.symbol as string) ?? null,
          quantity,
          averageCost,
          totalCost: round(quantity * averageCost, 2),
          known: names.has(r.symbol as string),
        };
      }),
    };
  }

  // The user's corrections during review.
  async update(
    userId: string,
    id: number,
    changes: { cashBalance: number | null; holdings: Row[] },
  ): Promise<PortfolioImport> {
    await this.inReview(userId, id);
    const warnings: string[] = [];
    const rows = cleanRows(changes.holdings, warnings);
    if (warnings.length) throw new BadRequestException(warnings.join(' '));
    const db = supabase();
    const { error } = await db
      .from('portfolio_imports')
      .update({
        cash_balance:
          changes.cashBalance === null ? null : round(changes.cashBalance, 2),
      })
      .eq('id', id);
    if (error) throw new ServiceUnavailableException('Could not save changes');
    const { error: e2 } = await db
      .from('imported_holdings')
      .delete()
      .eq('import_id', id);
    if (e2) throw new ServiceUnavailableException('Could not save changes');
    await this.saveRows(id, rows);
    return this.findOne(userId, id);
  }

  // UML confirm(): add any companies the app doesn't track yet (from DSE), create the
  // holdings, set the wallet to the statement's cash, and mark the import confirmed.
  async confirm(userId: string, id: number): Promise<PortfolioImport> {
    const imp = await this.inReview(userId, id);
    const reason = await this.ineligibleBecause(userId);
    if (reason) throw new ConflictException(reason);
    if (!imp.holdings.length && imp.cashBalance === null)
      throw new BadRequestException('There is nothing to import.');

    const unknown = imp.holdings.filter((h) => !h.known).map((h) => h.symbol);
    if (unknown.length) {
      const added = await this.marketSyncModel.addCompanies(unknown);
      const missing = unknown.filter((s) => !added.includes(s));
      if (missing.length)
        throw new BadRequestException(
          `These aren't DSE company codes: ${missing.join(', ')}. Correct or remove them, then confirm again.`,
        );
    }

    const db = supabase();
    if (imp.holdings.length) {
      const { error } = await db.from('holdings').insert(
        imp.holdings.map((h) => ({
          user_id: userId,
          symbol: h.symbol,
          quantity: h.quantity,
          saleable_quantity: h.quantity, // shares on a statement are settled
          average_cost: round(h.averageCost, 4),
        })),
      );
      if (error)
        throw new ServiceUnavailableException(
          `Holdings could not be created (${error.message})`,
        );
    }

    try {
      await this.setCash(userId, id, imp.cashBalance);
    } catch (e) {
      // Undo the holdings so the account is as it was.
      await db.from('holdings').delete().eq('user_id', userId);
      throw e;
    }

    const { error } = await db
      .from('portfolio_imports')
      .update({ status: 'confirmed', confirmed_at: new Date().toISOString() })
      .eq('id', id);
    if (error)
      throw new ServiceUnavailableException(
        'The account was set up, but the import could not be marked as done.',
      );
    return this.findOne(userId, id);
  }

  async cancel(userId: string, id: number): Promise<void> {
    await this.inReview(userId, id);
    const { error } = await supabase()
      .from('portfolio_imports')
      .update({ status: 'cancelled' })
      .eq('id', id);
    if (error) throw new ServiceUnavailableException('Could not cancel');
  }

  // ---- Helpers ---------------------------------------------------------------------------

  // An import initializes a new account: not after trading, holding shares, or importing.
  private async ineligibleBecause(userId: string): Promise<string | null> {
    const db = supabase();
    const [trades, holdings, done] = await Promise.all([
      db
        .from('trades')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId),
      db
        .from('holdings')
        .select('symbol', { count: 'exact', head: true })
        .eq('user_id', userId),
      db
        .from('portfolio_imports')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('status', 'confirmed'),
    ]);
    if (trades.error || holdings.error || done.error)
      throw new ServiceUnavailableException('Account check unavailable');
    if (done.count)
      return 'Your account has already been set up from a statement.';
    if (trades.count || holdings.count)
      return 'Importing is only for new accounts, before your first trade.';
    return null;
  }

  private async inReview(userId: string, id: number) {
    const imp = await this.findOne(userId, id);
    if (imp.status !== 'review')
      throw new ConflictException(`This import is already ${imp.status}.`);
    return imp;
  }

  // Moves the wallet to the statement's cash with one deposit or withdrawal. The key is
  // fixed per import, so retrying a confirm can never move the cash twice.
  private async setCash(userId: string, id: number, cash: number | null) {
    if (cash === null) return; // no cash on the statement: keep the starting cash
    const wallet = await this.walletModel.getWallet(userId);
    const change = round(cash - Number(wallet.ledgerBalance), 2);
    const key = `portfolio-import-${id}-cash`;
    if (change > 0)
      await this.walletModel.deposit(userId, change.toFixed(2), key);
    else if (change < 0)
      await this.walletModel.withdraw(userId, (-change).toFixed(2), key);
  }

  private async saveRows(importId: number, rows: Row[]) {
    if (!rows.length) return;
    const { error } = await supabase()
      .from('imported_holdings')
      .insert(
        rows.map((r) => ({
          import_id: importId,
          symbol: r.symbol,
          quantity: r.quantity,
          average_cost: round(r.averageCost, 4),
        })),
      );
    if (error)
      throw new ServiceUnavailableException('Could not save the holdings');
  }

  private async companyNames(symbols: string[]): Promise<Map<string, string>> {
    if (!symbols.length) return new Map();
    const { data } = await supabase()
      .from('companies')
      .select('symbol,name')
      .in('symbol', symbols);
    return new Map(
      (data ?? []).map((c) => [c.symbol as string, c.name as string]),
    );
  }
}

// Tidies rows read from a statement or typed in review: codes in capitals, whole share
// counts, positive prices, and one row per company (a repeated code is merged at its
// weighted average cost). Rows that can't be used are left out with a warning.
export function cleanRows(rows: Row[], warnings: string[]): Row[] {
  const merged = new Map<string, Row>();
  for (const raw of rows) {
    const symbol = String(raw.symbol ?? '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');
    const quantity = Number(raw.quantity);
    const averageCost = Number(raw.averageCost);
    if (!TRADING_CODE.test(symbol)) {
      warnings.push(`"${symbol || '(blank)'}" isn't a trading code.`);
      continue;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      warnings.push(
        `${symbol}: the share count must be a whole number above 0.`,
      );
      continue;
    }
    if (!Number.isFinite(averageCost) || averageCost <= 0) {
      warnings.push(`${symbol}: the average cost must be above 0.`);
      continue;
    }
    const prev = merged.get(symbol);
    if (prev) {
      const total = prev.quantity * prev.averageCost + quantity * averageCost;
      prev.quantity += quantity;
      prev.averageCost = total / prev.quantity;
    } else merged.set(symbol, { symbol, quantity, averageCost });
  }
  return [...merged.values()];
}

function round(value: number, places: number) {
  const f = 10 ** places;
  return Math.round(value * f) / f;
}
