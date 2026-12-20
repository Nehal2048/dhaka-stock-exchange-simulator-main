// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
// UML: MarketSync (one run) and SyncSchedule · Tables: market_syncs, market_sync_settings
// A run reads the DSE website (dse-website.ts) and the news API (NewsModel) and writes:
//   market         daily_quotes (a year of prices per company), daily_market_summaries (indices)
//   companies      companies (profile, EPS, NAV, dividend, marginability); can add new ones
//   announcements  announcements (each company's DSE disclosures)
//   news           news_articles (the News page reads these first, Feature 14)
// Every page that reads those tables (Features 3, 4, 5, 8, 10, 12, 13, 14, 18) shows the new
// data with no change on its side. After the prices, it asks PriceAlertModel.checkAll()
// (Feature 18) to trigger alerts. The automatic schedule is checked once a minute.
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotImplementedException,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { supabase } from '../config';
import {
  fetchCompanyPage,
  fetchMarginableSymbols,
  fetchMarketSummaries,
  type DseAnnouncement,
  type DseCompany,
  type DseMarketDay,
  type DseQuote,
} from './dse-website';
import { NewsModel } from './news.model';
import { PriceAlertModel } from './price-alert.model';

export const SYNC_PARTS = [
  'market',
  'companies',
  'announcements',
  'news',
] as const;

// One sync run (its row in the log).
export interface MarketSync {
  id: number;
  trigger: string; // 'manual' or 'schedule'
  status: string; // 'running', 'success' or 'failed'
  parts: string[]; // which of SYNC_PARTS it ran
  startedBy: string | null; // admin's name for manual runs
  startedAt: string;
  finishedAt: string | null;
  sessionDate: string | null; // latest trading day it brought in
  quotesUpdated: number; // daily_quotes rows added, changed or removed
  summariesUpdated: number; // days of index values added or changed
  companiesUpdated: number;
  announcementsAdded: number;
  newsAdded: number;
  error: string | null; // why a failed run failed
  warnings: string[]; // problems that didn't stop the run (e.g. one company)
}

// Automatic sync: on DSE trading days (Sunday to Thursday) at each of these times, Dhaka
// time (GMT+6). Hourly through the session (10:00–14:30) and once after the close.
export const DEFAULT_SYNC_TIMES = [
  '10:00',
  '11:00',
  '12:00',
  '13:00',
  '14:00',
  '15:00',
];

export interface SyncSchedule {
  enabled: boolean;
  times: string[]; // 'HH:MM', earliest first
}

export interface SyncStatus {
  lastSuccessAt: string | null;
  latestSessionDate: string | null; // newest trading day in daily_quotes
  companiesTracked: number;
  running: boolean;
  schedule: SyncSchedule;
  nextRunAt: string | null; // next scheduled sync, when the schedule is on
  runs: MarketSync[]; // newest first
}

interface MarketSyncRow {
  id: number;
  trigger: string;
  status: string;
  parts: string[] | null;
  started_by: string | null;
  started_at: string;
  finished_at: string | null;
  session_date: string | null;
  quotes_updated: number;
  summaries_updated: number | null;
  companies_updated: number | null;
  announcements_added: number | null;
  news_added: number | null;
  error: string | null;
  warnings: string | null;
}

// What a run has done so far.
interface RunTotals {
  sessionDate: string | null;
  quotesUpdated: number;
  summariesUpdated: number;
  companiesUpdated: number;
  announcementsAdded: number;
  newsAdded: number;
  warnings: string[];
  steps: number; // steps that worked; a run where none worked has failed
}

const STALE_AFTER_MS = 15 * 60_000; // still "running" after this = the server stopped mid-run
const PAGE_PAUSE_MS = 400; // between DSE pages, to go easy on their website
const NEWS_QUERIES = ['', 'Dhaka Stock Exchange']; // '' = Bangladesh business news
const QUOTE_FIELDS = [
  'ycp',
  'open',
  'high',
  'low',
  'ltp',
  'volume',
  'value',
  'trades',
] as const;

@Injectable()
export class MarketSyncModel implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private checking = false;

  constructor(
    private readonly newsModel: NewsModel,
    private readonly priceAlertModel: PriceAlertModel,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.runIfScheduled(), 60_000);
    this.timer.unref(); // never keeps the server process alive on its own
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async lastSuccessfulSync(): Promise<string | null> {
    const { data, error } = await supabase()
      .from('market_syncs')
      .select('finished_at')
      .eq('status', 'success')
      .not('finished_at', 'is', null)
      .order('finished_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new ServiceUnavailableException('Sync status is temporarily unavailable');
    return data?.finished_at ?? null;
  }

  // Last successful sync, whether one is running, the schedule and the recent runs.
  async getStatus(): Promise<SyncStatus> {
    await this.failStaleRuns();
    const db = supabase();
    const [runs, schedule, lastSuccess, latestQuote, companies] =
      await Promise.all([
        db
          .from('market_syncs')
          .select('*')
          .order('started_at', { ascending: false })
          .limit(20),
        this.getSchedule(),
        this.lastSuccessfulSync(),
        db
          .from('daily_quotes')
          .select('session_date')
          .order('session_date', { ascending: false })
          .limit(1)
          .maybeSingle(),
        db.from('companies').select('symbol', { count: 'exact', head: true }),
      ]);
    if (runs.error || latestQuote.error || companies.error)
      throw new ServiceUnavailableException(
        'Sync status is temporarily unavailable',
      );
    const rows = runs.data as MarketSyncRow[];
    const names = await this.namesOf(rows);
    return {
      lastSuccessAt: lastSuccess,
      latestSessionDate: latestQuote.data?.session_date ?? null,
      companiesTracked: companies.count ?? 0,
      running: rows.some((r) => r.status === 'running'),
      schedule,
      nextRunAt: nextRunAt(schedule),
      runs: rows.map((r) => this.toMarketSync(r, names)),
    };
  }

  // UML run(): starts a sync and returns its log row straight away. The work continues in
  // the background (the admin page refreshes until it finishes). One run at a time.
  async run(
    trigger: string,
    startedBy: string | null,
    parts: string[],
    addSymbols: string[] = [],
  ): Promise<MarketSync> {
    await this.failStaleRuns();
    const { data, error } = await supabase()
      .from('market_syncs')
      .insert({ trigger, started_by: startedBy, parts })
      .select('*')
      .single<MarketSyncRow>();
    if (error?.code === '23505')
      throw new ConflictException(
        'A sync is already running. Wait for it to finish.',
      );
    if (error || !data)
      throw new ServiceUnavailableException('Could not start the sync');
    this.execute(data.id, parts, addSymbols).catch((e) =>
      console.error(`Market sync ${data.id} could not be recorded:`, e),
    );
    return this.toMarketSync(data, await this.namesOf([data]));
  }

  async getSchedule(): Promise<SyncSchedule> {
    const { data, error } = await supabase()
      .from('market_sync_settings')
      .select('enabled, run_times')
      .eq('id', true)
      .maybeSingle();
    if (error)
      throw new ServiceUnavailableException(
        'Sync schedule is temporarily unavailable',
      );
    const times = (data?.run_times as string[] | null) ?? DEFAULT_SYNC_TIMES;
    return {
      enabled: data?.enabled ?? false,
      times: sortedTimes(times.map((t) => String(t).slice(0, 5))),
    };
  }

  // UML SyncSchedule.update(enabled, times)
  async setSchedule(
    schedule: SyncSchedule,
    updatedBy: string,
  ): Promise<SyncSchedule> {
    const times = sortedTimes(schedule.times);
    if (schedule.enabled && !times.length)
      throw new BadRequestException(
        'Add at least one time before turning automatic sync on',
      );
    const { error } = await supabase().from('market_sync_settings').upsert({
      id: true,
      enabled: schedule.enabled,
      run_times: times,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    });
    if (error)
      throw new ServiceUnavailableException('Could not save the schedule');
    return this.getSchedule();
  }

  // Adds these DSE companies (company data, a year of prices, announcements) right away,
  // outside the sync log. Codes DSE doesn't list as a company are skipped. Returns the
  // codes that were added. Used by Feature 15 when an imported statement holds a company
  // the app doesn't track yet.
  async addCompanies(symbols: string[]): Promise<string[]> {
    const totals: RunTotals = {
      sessionDate: null,
      quotesUpdated: 0,
      summariesUpdated: 0,
      companiesUpdated: 0,
      announcementsAdded: 0,
      newsAdded: 0,
      warnings: [],
      steps: 0,
    };
    const marginable = await fetchMarginableSymbols().catch(() => null);
    const added: string[] = [];
    for (const symbol of symbols.filter((s) => TRADING_CODE.test(s))) {
      const before = totals.companiesUpdated;
      await this.step(totals, symbol, () =>
        this.syncCompany(symbol, true, [], marginable, totals),
      );
      if (totals.companiesUpdated > before) added.push(symbol);
      await pause(PAGE_PAUSE_MS);
    }
    return added;
  }

  // ---- One run --------------------------------------------------------------------------

  private async execute(id: number, parts: string[], addSymbols: string[]) {
    const totals: RunTotals = {
      sessionDate: null,
      quotesUpdated: 0,
      summariesUpdated: 0,
      companiesUpdated: 0,
      announcementsAdded: 0,
      newsAdded: 0,
      warnings: [],
      steps: 0,
    };
    try {
      const wants = (part: string) => parts.includes(part);
      if (
        wants('market') ||
        wants('companies') ||
        wants('announcements') ||
        addSymbols.length
      )
        await this.syncCompanies(parts, addSymbols, totals);

      if (wants('market')) {
        await this.step(totals, 'Indices', async () => {
          totals.summariesUpdated = await this.saveSummaries(
            await fetchMarketSummaries(),
          );
        });
        await this.checkPriceAlerts(totals);
      }

      if (wants('news'))
        await this.step(totals, 'News', async () => {
          totals.newsAdded = await this.saveNews();
        });

      const failed = totals.steps === 0;
      await this.finish(
        id,
        failed ? 'failed' : 'success',
        totals,
        failed ? 'Nothing could be synced. See the warnings below.' : null,
      );
    } catch (e) {
      await this.finish(id, 'failed', totals, message(e));
    }
  }

  // One DSE page per company: profile, prices and announcements. New codes are added.
  private async syncCompanies(
    parts: string[],
    addSymbols: string[],
    totals: RunTotals,
  ) {
    const { data, error } = await supabase()
      .from('companies')
      .select('symbol')
      .order('symbol');
    if (error) throw new Error('Could not read the companies table');
    const known = new Set(data.map((c) => c.symbol as string));
    // Codes to add that can't be DSE trading codes are left out quietly.
    const symbols = [
      ...known,
      ...addSymbols.filter((s) => TRADING_CODE.test(s) && !known.has(s)),
    ];

    let marginable: Set<string> | null = null;
    if (parts.includes('companies') || addSymbols.some((s) => !known.has(s)))
      await this.step(totals, 'Marginable list', async () => {
        marginable = await fetchMarginableSymbols();
      });

    for (const symbol of symbols) {
      await pause(PAGE_PAUSE_MS);
      await this.step(totals, symbol, () =>
        this.syncCompany(symbol, !known.has(symbol), parts, marginable, totals),
      );
    }
  }

  private async syncCompany(
    symbol: string,
    isNew: boolean,
    parts: string[],
    marginable: Set<string> | null,
    totals: RunTotals,
  ) {
    const page = await fetchCompanyPage(symbol);
    // Only companies that exist on DSE are added; other codes are skipped quietly.
    if (isNew && (!page || !isCompanyShare(page.company))) return;
    if (!page) throw new Error('not found on the DSE website');

    // A new company brings all its data, whatever parts were chosen.
    if (isNew || parts.includes('companies')) {
      await this.saveCompany(page.company, isNew, marginable);
      totals.companiesUpdated++;
    }
    if (isNew || parts.includes('market')) {
      totals.quotesUpdated += await this.saveQuotes(symbol, page.quotes);
      if (
        page.asOfDate &&
        (!totals.sessionDate || page.asOfDate > totals.sessionDate)
      )
        totals.sessionDate = page.asOfDate;
    }
    if (isNew || parts.includes('announcements'))
      totals.announcementsAdded += await this.saveAnnouncements(
        symbol,
        page.url,
        page.announcements,
      );
  }

  private async saveCompany(
    c: DseCompany,
    isNew: boolean,
    marginable: Set<string> | null,
  ) {
    const fields = withoutNulls({
      name: c.name || null,
      sector: c.sector || null,
      category: /^[A-Z]$/.test(c.category) ? c.category : null,
      listing_year: c.listingYear,
      face_value: c.faceValue,
      shares_outstanding_mn: c.sharesOutstandingMn,
      eps: c.eps,
      nav_per_share: c.navPerShare,
      last_dividend_pct: c.lastDividendPct,
      marginable: marginable ? marginable.has(c.symbol) : null,
      isin: c.isin,
      scrip_code: c.scripCode,
      instrument: c.instrument,
      headquarters: c.headquarters,
    });
    const db = supabase();
    if (!isNew) {
      const { error } = await db
        .from('companies')
        .update(fields)
        .eq('symbol', c.symbol);
      if (error) throw new Error(`company data not saved (${error.message})`);
      return;
    }
    const missing = [
      'name',
      'sector',
      'category',
      'listing_year',
      'face_value',
      'shares_outstanding_mn',
    ].filter((k) => !(k in fields));
    if (missing.length)
      throw new Error(`DSE doesn't show its ${missing.join(', ')}`);
    const { error } = await db.from('companies').insert({
      eps: 0,
      nav_per_share: 0,
      last_dividend_pct: 0,
      marginable: false,
      indices: ['DSEX'],
      ...fields,
      symbol: c.symbol,
    });
    if (error) throw new Error(`company not added (${error.message})`);
  }

  // Writes the days that are new or changed. Days inside DSE's range that DSE doesn't list
  // were not trading days for this company (e.g. old simulated rows), so they are removed.
  private async saveQuotes(
    symbol: string,
    quotes: DseQuote[],
  ): Promise<number> {
    if (!quotes.length) throw new Error('no prices on the DSE website');
    const first = quotes[0].session_date;
    const last = quotes[quotes.length - 1].session_date;
    const db = supabase();
    const { data: saved, error } = await db
      .from('daily_quotes')
      .select(`session_date,${QUOTE_FIELDS.join(',')}`)
      .eq('symbol', symbol)
      .gte('session_date', first)
      .lte('session_date', last);
    if (error) throw new Error(`prices not read (${error.message})`);

    const rows = saved as unknown as Record<string, unknown>[];
    const byDate = new Map(rows.map((r) => [r.session_date as string, r]));
    const changed = quotes.filter((q) => {
      const row = byDate.get(q.session_date);
      return !row || QUOTE_FIELDS.some((f) => differs(row[f], q[f]));
    });
    const listed = new Set(quotes.map((q) => q.session_date));
    const extra = [...byDate.keys()].filter((d) => !listed.has(d));

    for (let i = 0; i < changed.length; i += 500) {
      const { error: e } = await db.from('daily_quotes').upsert(
        changed.slice(i, i + 500).map((q) => ({ symbol, ...q })),
        { onConflict: 'symbol,session_date' },
      );
      if (e) throw new Error(`prices not saved (${e.message})`);
    }
    if (extra.length) {
      const { error: e } = await db
        .from('daily_quotes')
        .delete()
        .eq('symbol', symbol)
        .in('session_date', extra);
      if (e) throw new Error(`old prices not removed (${e.message})`);
    }
    return changed.length + extra.length;
  }

  private async saveSummaries(days: DseMarketDay[]): Promise<number> {
    if (!days.length) return 0;
    const db = supabase();
    const { data, error } = await db
      .from('daily_market_summaries')
      .select('session_date,dsex,ds30,dses')
      .in(
        'session_date',
        days.map((d) => d.date),
      );
    if (error) throw new Error(error.message);
    const byDate = new Map(data.map((r) => [r.session_date as string, r]));
    const changed = days
      .map((d) => ({
        session_date: d.date,
        dsex: d.dsex === null ? null : round2(d.dsex),
        ds30: d.ds30 === null ? null : round2(d.ds30),
        dses: d.dses === null ? null : round2(d.dses),
      }))
      .filter((d) => {
        const row = byDate.get(d.session_date);
        return (
          !row ||
          differs(row.dsex, d.dsex) ||
          differs(row.ds30, d.ds30) ||
          differs(row.dses, d.dses)
        );
      });
    if (changed.length) {
      const { error: e } = await db
        .from('daily_market_summaries')
        .upsert(changed, { onConflict: 'session_date' });
      if (e) throw new Error(e.message);
    }
    return changed.length;
  }

  // Adds the disclosures that aren't stored yet (DSE's id keeps them unique).
  private async saveAnnouncements(
    symbol: string,
    url: string,
    items: DseAnnouncement[],
  ): Promise<number> {
    if (!items.length) return 0;
    const { data, error } = await supabase()
      .from('announcements')
      .upsert(
        items.map((a) => ({
          dse_id: a.dseId,
          symbol,
          title: a.title,
          body: a.body,
          published_on: a.publishedOn,
          source_url: url,
        })),
        { onConflict: 'dse_id', ignoreDuplicates: true },
      )
      .select('id');
    if (error) throw new Error(`announcements not saved (${error.message})`);
    return data.length;
  }

  // Stores the latest articles from the news API (new ones only, by URL).
  private async saveNews(): Promise<number> {
    const articles = new Map<string, Record<string, unknown>>();
    for (const query of NEWS_QUERIES)
      for (const a of await this.newsModel.fetchFromApi(query, 50))
        if (a.url?.startsWith('http') && a.title && a.title !== '[Removed]')
          articles.set(a.url, {
            url: a.url,
            title: a.title,
            source: a.source || 'Unknown source',
            summary: a.summary,
            image_url: a.imageUrl,
            published_at: a.publishedAt,
          });
    if (!articles.size) return 0;
    const { data, error } = await supabase()
      .from('news_articles')
      .upsert([...articles.values()], {
        onConflict: 'url',
        ignoreDuplicates: true,
      })
      .select('id');
    if (error) throw new Error(error.message);
    return data.length;
  }

  // Feature 18 isn't built yet ("not implemented"); that's not a sync problem.
  private async checkPriceAlerts(totals: RunTotals) {
    try {
      await this.priceAlertModel.checkAll();
    } catch (e) {
      if (!(e instanceof NotImplementedException))
        totals.warnings.push(`Price alerts: ${message(e)}`);
    }
  }

  // Runs one step; a failure becomes a warning and the run carries on.
  private async step(
    totals: RunTotals,
    label: string,
    work: () => Promise<void>,
  ) {
    try {
      await work();
      totals.steps++;
    } catch (e) {
      totals.warnings.push(`${label}: ${message(e)}`);
    }
  }

  private async finish(
    id: number,
    status: string,
    totals: RunTotals,
    error: string | null,
  ) {
    const { error: e } = await supabase()
      .from('market_syncs')
      .update({
        status,
        finished_at: new Date().toISOString(),
        session_date: totals.sessionDate,
        quotes_updated: totals.quotesUpdated,
        summaries_updated: totals.summariesUpdated,
        companies_updated: totals.companiesUpdated,
        announcements_added: totals.announcementsAdded,
        news_added: totals.newsAdded,
        error,
        warnings: totals.warnings.join('\n').slice(0, 8000) || null,
      })
      .eq('id', id);
    if (e) throw new Error(e.message);
  }

  // ---- Schedule and housekeeping ---------------------------------------------------------

  // Checked every minute. On a trading day (Sunday–Thursday, Dhaka time), take the latest
  // scheduled time that has passed; if no scheduled run has started since then, run now.
  // So a time missed while the server was off runs once when it's back, not several times.
  // Several servers can share the database; the "one running sync" rule in the table stops
  // them from running twice at once.
  private async runIfScheduled() {
    if (this.checking) return;
    this.checking = true;
    try {
      const schedule = await this.getSchedule();
      const now = dhakaNow();
      const due = [...schedule.times].reverse().find((t) => t <= now.time);
      if (!schedule.enabled || now.day > 4 || !due) return;
      const { count, error } = await supabase()
        .from('market_syncs')
        .select('id', { count: 'exact', head: true })
        .eq('trigger', 'schedule')
        .gte('started_at', `${now.date}T${due}:00+06:00`);
      if (error || count) return;
      await this.run('schedule', null, [...SYNC_PARTS]);
    } catch (e) {
      if (!(e instanceof ConflictException))
        console.error('Scheduled market sync did not start:', message(e));
    } finally {
      this.checking = false;
    }
  }

  // A run still "running" long after it started was cut off (server stopped).
  private async failStaleRuns() {
    await supabase()
      .from('market_syncs')
      .update({
        status: 'failed',
        finished_at: new Date().toISOString(),
        error: 'Interrupted: the server stopped during the sync.',
      })
      .eq('status', 'running')
      .lt('started_at', new Date(Date.now() - STALE_AFTER_MS).toISOString());
  }

  private async namesOf(rows: MarketSyncRow[]): Promise<Map<string, string>> {
    const ids = [
      ...new Set(rows.map((r) => r.started_by).filter((id) => id !== null)),
    ];
    if (!ids.length) return new Map();
    const { data } = await supabase()
      .from('profiles')
      .select('id,name')
      .in('id', ids);
    return new Map((data ?? []).map((p) => [p.id as string, p.name as string]));
  }

  private toMarketSync(
    r: MarketSyncRow,
    names: Map<string, string>,
  ): MarketSync {
    return {
      id: r.id,
      trigger: r.trigger,
      status: r.status,
      parts: r.parts ?? [...SYNC_PARTS],
      startedBy: r.started_by ? (names.get(r.started_by) ?? 'An admin') : null,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      sessionDate: r.session_date,
      quotesUpdated: r.quotes_updated ?? 0,
      summariesUpdated: r.summaries_updated ?? 0,
      companiesUpdated: r.companies_updated ?? 0,
      announcementsAdded: r.announcements_added ?? 0,
      newsAdded: r.news_added ?? 0,
      error: r.error,
      warnings: r.warnings ? r.warnings.split('\n') : [],
    };
  }
}

// The next scheduled time from now (Dhaka time, trading days only), as an ISO timestamp.
function nextRunAt(schedule: SyncSchedule): string | null {
  if (!schedule.enabled || !schedule.times.length) return null;
  const now = dhakaNow();
  for (let ahead = 0; ahead < 8; ahead++) {
    const day = new Date(
      Date.parse(`${now.date}T00:00:00Z`) + ahead * 86_400_000,
    );
    if (day.getUTCDay() > 4) continue; // Friday, Saturday: DSE closed
    const time = schedule.times.find((t) => ahead > 0 || t > now.time);
    if (time)
      return new Date(
        `${day.toISOString().slice(0, 10)}T${time}:00+06:00`,
      ).toISOString();
  }
  return null;
}

// DSE trading codes: letters and digits, sometimes with - & ( ), e.g. AL-HAJTEX, AMCL(PRAN).
export const TRADING_CODE = /^[A-Z0-9][A-Z0-9&()-]{0,14}$/;

// Not companies: mutual funds (Feature 19) and bonds are listed by DSE too.
const NOT_COMPANIES = [
  'Mutual Funds',
  'Corporate Bond',
  'Treasury Bond',
  'Debenture',
];

function isCompanyShare(c: DseCompany) {
  return (
    (!c.instrument || c.instrument === 'Equity') &&
    !NOT_COMPANIES.includes(c.sector)
  );
}

// 'HH:MM' times without repeats, earliest first.
function sortedTimes(times: string[]) {
  return [...new Set(times)].sort();
}

// Dhaka is UTC+6 all year.
function dhakaNow() {
  const d = new Date(Date.now() + 6 * 3_600_000);
  const iso = d.toISOString();
  return {
    date: iso.slice(0, 10),
    time: iso.slice(11, 16),
    day: d.getUTCDay(),
  };
}

function differs(saved: unknown, value: number | null): boolean {
  if (saved === null || saved === undefined || value === null)
    return saved !== value && !(saved == null && value == null);
  return Math.abs(Number(saved) - value) > 0.005;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function withoutNulls(fields: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(fields).filter(([, v]) => v !== null && v !== undefined),
  );
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function pause(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
