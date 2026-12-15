// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
// Reads public pages of the Dhaka Stock Exchange website (www.dse.com.bd) for the market
// data sync. DSE has no public API (its robots.txt disallows /api), so this reads the data
// each page already carries for the browser. Three kinds of page are used:
//   /company/GP                one company: profile, a year of daily prices, disclosures
//   /recent-market-information DSEX / DS30 / DSES for about the last month
//   /marginable-securities     the companies that are marginable
// If DSE changes its website, this is the only file that needs updating.
import { round } from './quote.model';

const BASE_URL = 'https://www.dse.com.bd';
const USER_AGENT = 'DSESimulatorSync/1.0 (educational project)';

// DSE's page data gives each sector as a short key; these are the names DSE shows for them.
const SECTOR_NAMES: Record<string, string> = {
  Bank: 'Bank',
  Cement: 'Cement',
  Ceramic: 'Ceramics Sector',
  CorpBond: 'Corporate Bond',
  Debenture: 'Debenture',
  Engineering: 'Engineering',
  'Financial In': 'Financial Institutions',
  FoodAllied: 'Food & Allied',
  FuelPower: 'Fuel & Power',
  IT: 'IT Sector',
  Insurance: 'Insurance',
  Jute: 'Jute',
  Misc: 'Miscellaneous',
  MutFund: 'Mutual Funds',
  PaperPrint: 'Paper & Printing',
  PharmaChem: 'Pharmaceuticals & Chemicals',
  ServRealEst: 'Services & Real Estate',
  TBond: 'Treasury Bond',
  Tannery: 'Tannery Industries',
  Telecom: 'Telecommunication',
  Textile: 'Textile',
  TravelLeisur: 'Travel & Leisure',
};

// One company's information, in the companies table's terms. null = not on the page.
export interface DseCompany {
  symbol: string;
  name: string;
  sector: string;
  category: string;
  instrument: string | null; // 'Equity', 'Mutual Fund', ...
  listingYear: number | null;
  faceValue: number | null;
  sharesOutstandingMn: number | null;
  eps: number | null;
  navPerShare: number | null;
  lastDividendPct: number | null; // latest year's cash dividend, % of face value
  isin: string | null;
  scripCode: string | null;
  headquarters: string | null;
}

// One trading day in the daily_quotes table's shape (value in BDT).
export interface DseQuote {
  session_date: string;
  ycp: number;
  open: number;
  high: number;
  low: number;
  ltp: number;
  volume: number;
  value: number;
  trades: number;
}

export interface DseAnnouncement {
  dseId: string;
  title: string;
  body: string;
  publishedOn: string; // YYYY-MM-DD
}

export interface DseCompanyPage {
  url: string;
  company: DseCompany;
  asOfDate: string | null; // the latest trading day on the page
  quotes: DseQuote[]; // oldest first; the last one is the latest trading day
  announcements: DseAnnouncement[];
}

// One day's index values.
export interface DseMarketDay {
  date: string;
  dsex: number | null;
  ds30: number | null;
  dses: number | null;
}

// Everything DSE shows for one company, or null when DSE has no such trading code.
export async function fetchCompanyPage(
  symbol: string,
): Promise<DseCompanyPage | null> {
  const path = `/company/${encodeURIComponent(symbol)}`;
  const data = await getPageData(path);
  const marker = `"company":{"code":${JSON.stringify(symbol)}`;
  const at = data?.indexOf(marker) ?? -1;
  if (!data || at < 0) return null;
  const c = jsonAt(data, at + '"company":'.length) as Record<string, unknown>;

  const seriesAt = data.indexOf('"series":[{"t":');
  const series =
    seriesAt < 0 ? [] : jsonAt(data, seriesAt + '"series":'.length);
  const notesAt = data.indexOf('"recentAnnouncements":[');
  const notes =
    notesAt < 0 ? [] : jsonAt(data, notesAt + '"recentAnnouncements":'.length);

  return {
    url: BASE_URL + path,
    company: toCompany(symbol, c),
    asOfDate: isDate(c.asOfDate) ? c.asOfDate : null,
    quotes: toQuotes(series as unknown[], c),
    announcements: (notes as unknown[])
      .map((n) => toAnnouncement(data, n))
      .filter((n): n is DseAnnouncement => n !== null),
  };
}

// DSEX, DS30 and DSES for the trading days on DSE's recent market information page.
export async function fetchMarketSummaries(): Promise<DseMarketDay[]> {
  const data = await getPageData('/recent-market-information');
  const at = data?.indexOf('"initialRows":[') ?? -1;
  if (!data || at < 0)
    throw new Error('Market summary not found on the DSE website');
  const rows = jsonAt(data, at + '"initialRows":'.length) as Record<
    string,
    unknown
  >[];
  return rows
    .filter((r) => isDate(r.date))
    .map((r) => ({
      date: r.date as string,
      dsex: positive(r.dsex),
      ds30: positive(r.ds30),
      dses: positive(r.dses),
    }));
}

// Every trading code DSE lists (about 630), from its companies page. Kept for 12 hours.
// Used by the statement reader (Feature 15) to tell trading codes from ordinary words.
let listed: { codes: Set<string>; at: number } | null = null;
export async function fetchListedSymbols(): Promise<Set<string>> {
  if (listed && Date.now() - listed.at < 12 * 3_600_000) return listed.codes;
  const data = await getPageData('/companies');
  if (!data) throw new Error('Company list not found on the DSE website');
  const codes = new Set(
    [...data.matchAll(/\{"code":"([^"]+)","name":/g)].map((m) => m[1]),
  );
  if (codes.size < 100)
    throw new Error('Company list not found on the DSE website');
  listed = { codes, at: Date.now() };
  return codes;
}

// Trading codes on DSE's list of marginable securities.
export async function fetchMarginableSymbols(): Promise<Set<string>> {
  const data = await getPageData('/marginable-securities');
  // The list is the array of {code, name, category} objects (the price ticker has more keys).
  const at =
    data?.search(/\[\{"code":"[^"]*","name":"[^"]*","category":"[^"]*"\}/) ??
    -1;
  if (!data || at < 0)
    throw new Error('Marginable list not found on the DSE website');
  const list = jsonAt(data, at) as { code?: unknown }[];
  return new Set(
    list.map((s) => s.code).filter((c): c is string => typeof c === 'string'),
  );
}

function toCompany(symbol: string, c: Record<string, unknown>): DseCompany {
  const faceValue = positive(c.faceValue);
  const paidUp = positive(c.paidUpCapital); // BDT
  const dividends = Array.isArray(c.dividendHistory)
    ? (c.dividendHistory as { year?: unknown; cash?: unknown }[])
    : [];
  const latestDividend = dividends
    .filter((d) => typeof d.year === 'number')
    .sort((a, b) => (b.year as number) - (a.year as number))[0];
  return {
    symbol,
    name: text(c.name),
    sector: SECTOR_NAMES[text(c.sector)] ?? text(c.sector),
    category: text(c.category),
    instrument: text(c.instrumentType) || null,
    listingYear: Number.isInteger(c.listingYear)
      ? (c.listingYear as number)
      : null,
    faceValue,
    sharesOutstandingMn:
      faceValue && paidUp
        ? Math.round((paidUp / faceValue / 1e6) * 1e4) / 1e4
        : null,
    eps: number(c.eps),
    navPerShare: number(c.nav) ?? number(c.bookValue),
    lastDividendPct: latestDividend ? (number(latestDividend.cash) ?? 0) : null,
    isin: text(c.isin) || null,
    scripCode: c.scripCode == null ? null : text(String(c.scripCode)) || null,
    headquarters: text(c.hq) || text(c.registeredOffice) || null,
  };
}

// A year of daily prices. Yesterday's close comes from the day before; the page gives the
// day's traded value only for the latest session, so older days use price × volume.
function toQuotes(series: unknown[], c: Record<string, unknown>): DseQuote[] {
  const days = series
    .map((p) => p as Record<string, unknown>)
    .filter((p) => isDate(p.date) && positive(p.price) !== null)
    .sort((a, b) => (a.date as string).localeCompare(b.date as string));

  const quotes: DseQuote[] = [];
  // The first day only gives the second day its yesterday's close.
  for (let i = 1; i < days.length; i++) {
    const day = days[i];
    const close = positive(day.price)!;
    const volume = whole(day.volume);
    quotes.push(
      quote(day.date as string, {
        ycp: positive(days[i - 1].price)!,
        open: positive(day.open) ?? close,
        high: positive(day.high) ?? close,
        low: positive(day.low) ?? close,
        close,
        volume,
        trades: whole(day.trades),
        value: round(close * volume),
      }),
    );
  }

  // The latest session is exact: DSE's own yesterday's close and traded value.
  const s = (c.sessionQuote ?? {}) as Record<string, unknown>;
  const date = c.asOfDate;
  const close =
    positive(s.close) ?? positive(s.lastPrice) ?? positive(s.prevClose);
  if (isDate(date) && close !== null) {
    const latest = quote(date, {
      ycp: positive(s.prevClose) ?? close,
      open: positive(s.open) ?? close, // 0 when the share didn't trade
      high: positive(s.high) ?? close,
      low: positive(s.low) ?? close,
      close,
      volume: whole(s.volume),
      trades: whole(s.trades),
      value: round((number(s.valueMn) ?? 0) * 1e6),
    });
    const same = quotes.findIndex((q) => q.session_date === date);
    if (same >= 0) quotes[same] = latest;
    else if (!quotes.length || quotes[quotes.length - 1].session_date < date)
      quotes.push(latest);
  }
  return quotes;
}

function quote(
  date: string,
  p: {
    ycp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    trades: number;
    value: number;
  },
): DseQuote {
  return {
    session_date: date,
    ycp: p.ycp,
    open: p.open,
    // Keep the day's range consistent with its open and close.
    high: Math.max(p.high, p.open, p.close),
    low: Math.min(p.low, p.open, p.close),
    ltp: p.close,
    volume: p.volume,
    value: p.value,
    trades: p.trades,
  };
}

function toAnnouncement(data: string, n: unknown): DseAnnouncement | null {
  const a = (n ?? {}) as Record<string, unknown>;
  const publishedOn = dseDate(a.date);
  const title = text(a.summary) || text(a.type);
  if (a.id == null || !publishedOn || !title) return null;
  return {
    dseId: String(a.id),
    title,
    body: longText(data, a.body) || title,
    publishedOn,
  };
}

// Fetches one page and returns the data Next.js streams into it for the browser
// (the strings passed to self.__next_f.push), joined together.
async function getPageData(path: string): Promise<string | null> {
  const res = await fetch(BASE_URL + path, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 404) return null;
  if (!res.ok)
    throw new Error(`DSE website answered ${res.status} for ${path}`);
  const html = await res.text();
  const chunks: string[] = [];
  for (const m of html.matchAll(
    /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g,
  ))
    chunks.push(JSON.parse(m[1]) as string);
  return chunks.join('');
}

// Parses the JSON object or array that starts at data[start].
function jsonAt(data: string, start: number): unknown {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < data.length; i++) {
    const ch = data[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '{' || ch === '[') depth++;
    else if (ch === '}' || ch === ']') {
      depth--;
      if (depth === 0) return JSON.parse(data.slice(start, i + 1));
    }
  }
  throw new Error('The DSE page data ended unexpectedly');
}

// Long texts are sent as separate rows ("28:T463,<text>", length in UTF-8 bytes) and the
// field holds a reference ("$28").
function longText(data: string, value: unknown): string {
  if (typeof value !== 'string') return '';
  const ref = /^\$([0-9a-f]+)$/.exec(value);
  if (!ref) return text(value);
  const row = new RegExp(`(?:^|\\n)${ref[1]}:T([0-9a-f]+),`).exec(data);
  if (!row) return '';
  const bytes = parseInt(row[1], 16);
  const from = row.index + row[0].length;
  return Buffer.from(data.slice(from, from + bytes))
    .subarray(0, bytes)
    .toString('utf8')
    .trim();
}

const MONTHS: Record<string, string> = {
  Jan: '01',
  Feb: '02',
  Mar: '03',
  Apr: '04',
  May: '05',
  Jun: '06',
  Jul: '07',
  Aug: '08',
  Sep: '09',
  Oct: '10',
  Nov: '11',
  Dec: '12',
};

// "27 Oct 2026" -> "2026-10-27"
function dseDate(value: unknown): string | null {
  const m = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/.exec(text(value));
  if (!m || !MONTHS[m[2]]) return null;
  return `${m[3]}-${MONTHS[m[2]]}-${m[1].padStart(2, '0')}`;
}

function isDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// Plain text; "$undefined" (no value) becomes ''. A leading "$$" stands for a literal "$".
function text(value: unknown): string {
  if (typeof value !== 'string') return '';
  if (value.startsWith('$$')) return value.slice(1).trim();
  return value.startsWith('$') ? '' : value.trim();
}

function number(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function positive(value: unknown): number | null {
  const n = number(value);
  return n !== null && n > 0 ? n : null;
}

function whole(value: unknown): number {
  return Math.max(0, Math.round(number(value) ?? 0));
}
