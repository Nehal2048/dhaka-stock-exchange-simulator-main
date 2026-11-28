'use client';

// Feature 4: Daily Market Overview · Owner: Jubair
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getMarketOverview, type MarketMover, type MarketOverview } from '@/lib/market-api';

const num2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-IN');

export function DashboardMarketOverview() {
  const [data, setData] = useState<MarketOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getMarketOverview(5)
      .then(setData)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Failed to load market overview'),
      );
  }, []);

  if (error) {
    return (
      <section className="rounded-xl border border-danger-border bg-danger-bg p-5 text-sm text-danger">
        {error}
      </section>
    );
  }

  if (!data) {
    return (
      <section className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">
        Loading market overview…
      </section>
    );
  }

  return (
    <section className="space-y-5 rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-foreground">Daily Market Overview</h2>
        {data.sessionDate && (
          <span className="text-xs text-muted">
            Session:{' '}
            {new Date(data.sessionDate).toLocaleDateString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </span>
        )}
      </div>

      {/* Indices */}
      <dl className="grid grid-cols-3 gap-3">
        <IndexCard label="DSEX" value={data.dsex} />
        <IndexCard label="DS30" value={data.ds30} />
        <IndexCard label="DSES" value={data.dses} />
      </dl>

      {/* Market Totals & Breadth */}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MetricCard label="Turnover" value={`BDT ${num2.format(data.totalTurnover / 1e6)} mn`} />
        <MetricCard label="Volume" value={whole.format(data.totalVolume)} />
        <MetricCard label="Trades" value={whole.format(data.totalTrades)} />
        <MetricCard label="Advancing" value={whole.format(data.advancing)} tone="success" />
        <MetricCard label="Declining" value={whole.format(data.declining)} tone="danger" />
        <MetricCard label="Unchanged" value={whole.format(data.unchanged)} />
      </dl>

      {/* Top Gainers & Top Losers */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <MoversTable title="Top Gainers" movers={data.topGainers} positive />
        <MoversTable title="Top Losers" movers={data.topLosers} positive={false} />
      </div>
    </section>
  );
}

export default DashboardMarketOverview;

function IndexCard({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="rounded-lg border border-border bg-surface-muted p-3">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="mt-1 text-lg font-bold tabular-nums text-foreground">
        {value !== null ? num2.format(value) : '—'}
      </dd>
    </div>
  );
}

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'success' | 'danger';
}) {
  const toneClass =
    tone === 'success'
      ? 'text-success'
      : tone === 'danger'
        ? 'text-danger'
        : 'text-foreground';

  return (
    <div className="rounded-lg border border-border bg-surface-muted p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 text-base font-semibold tabular-nums ${toneClass}`}>{value}</dd>
    </div>
  );
}

function MoversTable({
  title,
  movers,
  positive,
}: {
  title: string;
  movers: MarketMover[];
  positive: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="border-b border-border bg-surface-muted px-4 py-2.5 text-sm font-semibold text-foreground">
        {title}
      </div>
      {movers.length === 0 ? (
        <p className="p-4 text-sm text-muted">No data available.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface-muted text-xs text-muted">
            <tr>
              <th className="px-4 py-2">Symbol</th>
              <th className="px-4 py-2 text-right">LTP</th>
              <th className="px-4 py-2 text-right">Change</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {movers.map((m) => (
              <tr key={m.symbol} className="hover:bg-surface-muted">
                <td className="px-4 py-2">
                  <Link href={`/companies/${m.symbol}`} className="font-mono font-semibold text-link hover:underline">
                    {m.symbol}
                  </Link>
                  <p className="truncate text-xs text-muted max-w-[180px]">{m.name}</p>
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-foreground">
                  {num2.format(m.ltp)}
                </td>
                <td
                  className={`px-4 py-2 text-right font-medium tabular-nums ${
                    positive ? 'text-success' : 'text-danger'
                  }`}
                >
                  {positive ? '+' : ''}
                  {num2.format(m.changePct)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}