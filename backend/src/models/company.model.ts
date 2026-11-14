// Feature 3: Listed Companies Directory · Owner: Tahmid
// Feature 5: one company's details page · Owner: Jubair
// UML: Company. Company information (table companies). Prices come from QuoteModel.
import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { supabase } from '../config';
import { QuoteModel, round } from './quote.model';

// One listed company.
export interface Company {
  symbol: string;
  name: string;
  sector: string;
  category: string;
  marginable: boolean;
  listingYear: number | null;
  // Optional profile columns; null until added to the companies table.
  isin: string | null;
  scripCode: string | null;
  instrument: string | null;
  headquarters: string | null;
  eps: number;
  navPerShare: number;
  faceValue: number;
  sharesOutstandingMn: number;
  paidUpCapitalMn: number;
  lastDividendPct: number;
}

// The company details page: the company, its latest session and ratios that need both.
// Price fields are null when the company has no prices yet.
export interface CompanyFinancialDetails extends Company {
  sessionDate: string | null;
  ltp: number | null;
  open: number | null;
  close: number | null;
  ycp: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
  value: number | null;
  trades: number | null;
  change: number | null;
  changePct: number | null;
  week52High: number | null;
  week52Low: number | null;
  peRatio: number | null;
  marketCapMn: number | null;
}

@Injectable()
export class CompanyModel {
  constructor(private readonly quoteModel: QuoteModel) {}

  async findCompanies(search?: string, sector?: string) {
    // Query buildup using central config
    let query = supabase().from('companies').select('*'); // every column the directory table shows (category, EPS, NAV, ...)

    // Apply exact match for sector if provided
    if (sector) {
      query = query.eq('sector', sector);
    }

    // Apply case-insensitive search for symbol OR company name
    if (search) {
      query = query.or(`symbol.ilike.%${search}%,name.ilike.%${search}%`);
    }

    // Default sorting alphabetically by symbol
    query = query.order('symbol', { ascending: true });

    const { data, error } = await query;

    if (error) {
      console.error('Supabase query error:', error.message);
      throw new InternalServerErrorException(
        'Failed to fetch companies from the database',
      );
    }

    return data;
  }

  // One company's information; 404 for an unknown ticker.
  async findBySymbol(symbol: string): Promise<Company> {
    const code = symbol.toUpperCase();
    const { data: row, error } = await supabase()
      .from('companies')
      .select('*')
      .eq('symbol', code)
      .maybeSingle();
    if (error) throw new InternalServerErrorException(error.message);
    if (!row) throw new NotFoundException(`No company with ticker ${code}`);
    return {
      symbol: row.symbol,
      name: row.name,
      sector: row.sector,
      category: row.category,
      marginable: row.marginable,
      listingYear: row.listing_year ?? null,
      isin: row.isin ?? null,
      scripCode: row.scrip_code ?? null,
      instrument: row.instrument ?? null,
      headquarters: row.headquarters ?? null,
      eps: row.eps,
      navPerShare: row.nav_per_share,
      faceValue: row.face_value,
      sharesOutstandingMn: row.shares_outstanding_mn,
      paidUpCapitalMn: round(row.face_value * row.shares_outstanding_mn),
      lastDividendPct: row.last_dividend_pct,
    };
  }

  // The details page: company + latest quote + 52-week range + price-based ratios.
  async findCompanyDetails(symbol: string): Promise<CompanyFinancialDetails> {
    const company = await this.findBySymbol(symbol);
    const quote = await this.quoteModel.getLatestQuote(company.symbol);
    const range = quote
      ? await this.quoteModel.get52WeekRange(company.symbol, quote.date)
      : null;
    const ltp = quote?.close ?? null;
    return {
      ...company,
      sessionDate: quote?.date ?? null,
      ltp,
      open: quote?.open ?? null,
      close: ltp,
      ycp: quote?.ycp ?? null,
      high: quote?.high ?? null,
      low: quote?.low ?? null,
      volume: quote?.volume ?? null,
      value: quote?.value ?? null,
      trades: quote?.trades ?? null,
      change: quote?.change ?? null,
      changePct: quote?.changePct ?? null,
      week52High: range?.high ?? null,
      week52Low: range?.low ?? null,
      peRatio:
        ltp !== null && company.eps > 0 ? round(ltp / company.eps) : null,
      marketCapMn:
        ltp !== null ? round(ltp * company.sharesOutstandingMn) : null,
    };
  }
}
