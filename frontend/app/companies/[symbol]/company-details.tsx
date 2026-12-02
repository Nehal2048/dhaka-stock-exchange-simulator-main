'use client';

// Feature 5: Individual Company Details and Stock Analysis · Owner: Jubair
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, token } from '@/lib/api';
import {
  CompanyFinancials,
  PriceHistory,
  getCompanyDetails,
  getCompanyHistory,
} from '@/lib/company-details-api';
import { PriceChart, type ChartView, type Metric } from './price-chart';
import { TradePanel } from '../../components/trade-panel';
import { WatchlistButton } from '../../components/watchlist-button';
import { CompanyAnnouncements } from '../../components/company-announcements';
import { CompanyPriceAlert } from '../../components/company-price-alert';
import { CompanyComments } from '../../components/company-comments';

const RANGES = [
  { label: '1W', days: 7 },
  { label: '1M', days: 30 },
  { label: '3M', days: 91 },
  { label: '6M', days: 182 },
  { label: '1Y', days: 365 },
] as const;

const METRICS: { value: Metric; label: string }[] = [
  { value: 'close', label: 'Closing Price' },
  { value: 'trades', label: 'Total Trade' },
  { value: 'volume', label: 'Total Volume' },
];

const bdt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-IN');
const money = (v: number | null | undefined) => (v == null ? null : `BDT ${bdt.format(v)}`);
const count = (v: number | null | undefined) => (v == null ? null : whole.format(v));
const mn = (v: number | null | undefined) => (v == null ? null : `BDT ${bdt.format(v)} mn`);

export default function CompanyDetails({ symbol }: { symbol: string }) {
  const router = useRouter();
  const [details, setDetails] = useState<CompanyFinancials | null>(null);
  const [history, setHistory] = useState<PriceHistory[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState(91);
  const [metric, setMetric] = useState<Metric>('close');
  const [view, setView] = useState<ChartView>('line');

  // Load the company and one year of prices; shorter ranges are cut from that year.
  useEffect(() => {
    if (!token.get()) {
      router.replace('/login');
      return;
    }
    Promise.all([getCompanyDetails(symbol), getCompanyHistory(symbol, 365)])
      .then(([company, prices]) => {
        setDetails(company);
        setHistory(prices);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace('/login');
          return;
        }
        setError(err instanceof Error ? err.message : `Could not load ${symbol}`);
      });
  }, [symbol, router]);

  const points = useMemo(() => {
    if (history.length === 0) return [];
    const since = new Date(history[history.length - 1].date);
    since.setDate(since.getDate() - range);
    const from = since.toISOString().slice(0, 10);
    return history.filter((d) => d.date > from);
  }, [history, range]);

  if (error) return <p className="text-danger">{error}</p>;
  if (!details) return <p className="text-muted">Loading {symbol}…</p>;

  const d = details;
  const up = (d.change ?? 0) > 0;
  const down = (d.change ?? 0) < 0;
  const changeColor = up ? 'text-success' : down ? 'text-danger' : 'text-muted';
  const rangeLabel = RANGES.find((r) => r.days === range)?.label;
  const debut = d.listingYear ? String(d.listingYear) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <section id="overview" className="scroll-mt-4 rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-mono text-3xl font-bold tracking-tight">{d.symbol}</h1>
              <Badge>{d.category}</Badge>
              {d.marginable && <Badge muted>Marginable</Badge>}
              {/* Feature 12 · Jubair (app/components/watchlist-button.tsx) */}
              <WatchlistButton symbol={d.symbol} />
            </div>
            <p className="text-lg font-medium">{d.name}</p>
            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              <Meta label="ISIN" value={d.isin} />
              <Meta label="Scrip code" value={d.scripCode} />
              <Meta label="Instrument" value={d.instrument ?? 'Equity'} />
              <Meta label="Debut" value={debut} />
            </dl>
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge muted>{d.sector}</Badge>
              <Badge muted>DSE</Badge>
            </div>
            {d.headquarters && <p className="text-sm text-muted">HQ · {d.headquarters}</p>}
          </div>

          <div className="text-right">
            <p className="text-4xl font-bold tabular-nums">{money(d.ltp) ?? '—'}</p>
            {d.change !== null ? (
              <p className={`font-semibold tabular-nums ${changeColor}`}>
                {up ? '▲' : down ? '▼' : ''} {up ? '+' : ''}
                {bdt.format(d.change)} ({up ? '+' : ''}
                {bdt.format(d.changePct ?? 0)}%) today
              </p>
            ) : (
              <p className="text-muted">No price data yet</p>
            )}
            <dl className="mt-2 space-y-0.5 text-sm tabular-nums">
              <Inline label="Closing" value={money(d.close)} />
              <Inline label="Yesterday's close" value={money(d.ycp)} />
            </dl>
            <button
              type="button"
              onClick={() => window.print()}
              className="mt-3 rounded-lg border border-border-strong px-3 py-1.5 text-sm hover:bg-surface-muted print:hidden"
            >
              Print / Save as PDF
            </button>
          </div>
        </div>

        <nav className="mt-5 flex gap-4 border-t border-border pt-3 text-sm print:hidden">
          <a href="#overview" className="text-link hover:underline">Overview</a>
          <a href="#charts" className="text-link hover:underline">Price &amp; Charts</a>
          <a href="#trade" className="text-link hover:underline">Trade</a>
          <a href="#financials" className="text-link hover:underline">Financials</a>
          <a href="#announcements" className="text-link hover:underline">Announcements</a>
          <a href="#discussion" className="text-link hover:underline">Discussion</a>
        </nav>
      </section>

      {/* Today's trading */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Stat label="Open" value={money(d.open)} />
          <Stat label="High" value={money(d.high)} />
          <Stat label="Low" value={money(d.low)} />
          <Stat label="Volume" value={count(d.volume)} />
          <Stat label="Trades" value={count(d.trades)} />
          <Stat label="Value" value={d.value == null ? null : mn(d.value / 1e6)} />
          <Stat label="52W High" value={money(d.week52High)} />
          <Stat label="52W Low" value={money(d.week52Low)} />
        </dl>
        <p className="mt-3 text-xs text-muted">
          Change is based on yesterday&apos;s closing price and the last trading price
          {d.sessionDate && ` (session ${new Date(d.sessionDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })})`}.
        </p>
      </section>

      {/* Chart */}
      <section id="charts" className="scroll-mt-4 rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            {METRICS.find((m) => m.value === metric)?.label} · {rangeLabel}
          </h2>
          <Segmented
            label="Time range"
            options={RANGES.map((r) => ({ value: r.days, label: r.label }))}
            value={range}
            onChange={setRange}
          />
        </div>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Segmented label="Measure" options={METRICS} value={metric} onChange={setMetric} />
          <Segmented
            label="Chart type"
            options={[
              { value: 'line' as ChartView, label: 'Line' },
              { value: 'candle' as ChartView, label: 'Candlestick', disabled: metric !== 'close' },
            ]}
            value={metric === 'close' ? view : 'line'}
            onChange={setView}
          />
        </div>
        <PriceChart data={points} metric={metric} view={metric === 'close' ? view : 'line'} />
        <p className="mt-3 text-xs text-muted print:hidden">
          Touch and drag (or hover) over the chart to see each day&apos;s values.
          {metric !== 'close' && ' Candlesticks are available for Closing Price.'}
        </p>
      </section>

      {/* Buy / sell (Feature 6 · Nehal, app/components/trade-panel.tsx) */}
      <div id="trade" className="scroll-mt-4 print:hidden">
        <TradePanel symbol={d.symbol} />
      </div>

      {/* Feature 18 · Tahmid (app/components/company-price-alert.tsx) */}
      <div id="alert" className="scroll-mt-4 print:hidden">
        <CompanyPriceAlert symbol={d.symbol} />
      </div>

      {/* Key statistics */}
      <section id="financials" className="scroll-mt-4 rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h2 className="mb-4 text-lg font-semibold">Key statistics</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Market Cap" value={mn(d.marketCapMn)} />
          <Stat label="P/E Ratio" value={d.peRatio != null ? `${bdt.format(d.peRatio)}x` : d.eps <= 0 ? 'N/A (loss)' : null} />
          <Stat label="EPS (TTM)" value={money(d.eps)} negative={d.eps < 0} />
          <Stat label="NAV / Share" value={money(d.navPerShare)} />
          <Stat label="Face Value" value={money(d.faceValue)} />
          <Stat label="Paid-up Capital" value={mn(d.paidUpCapitalMn)} />
          <Stat label="Shares Outstanding" value={`${bdt.format(d.sharesOutstandingMn)} mn`} />
          <Stat label="Last Dividend" value={`${bdt.format(d.lastDividendPct)}%`} />
          <Stat label="Price / NAV" value={d.ltp != null && d.navPerShare > 0 ? `${bdt.format(d.ltp / d.navPerShare)}x` : null} />
        </dl>
      </section>

      {/* Feature 14 · Tahmid (app/components/company-announcements.tsx) */}
      <div id="announcements" className="scroll-mt-4 print:hidden">
        <CompanyAnnouncements symbol={d.symbol} />
      </div>

      {/* Feature 20 · Tahmid (app/components/company-comments.tsx) */}
      <div id="discussion" className="scroll-mt-4 print:hidden">
        <CompanyComments symbol={d.symbol} />
      </div>
    </div>
  );
}

function Badge({ children, muted }: { children: React.ReactNode; muted?: boolean }) {
  return (
    <span
      className={`rounded-md border border-border px-2 py-0.5 text-xs font-semibold ${muted ? 'font-normal text-muted' : ''}`}
    >
      {children}
    </span>
  );
}

// Shown only when a value exists.
function Meta({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex gap-1">
      <dt>{label} ·</dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}

function Inline({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <div className="flex justify-end gap-2">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function Stat({ label, value, negative }: { label: string; value: string | null; negative?: boolean }) {
  if (!value) return null;
  return (
    <div className="rounded-lg border border-border bg-surface-muted p-3">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`text-lg font-semibold tabular-nums ${negative ? 'text-danger' : ''}`}>{value}</dd>
    </div>
  );
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-border-strong p-0.5 print:hidden">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          disabled={o.disabled}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
            value === o.value ? 'bg-surface-muted font-medium text-foreground' : 'text-muted hover:text-foreground'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
