'use client';

// Feature 11: Portfolio Equity and Account Summary · Owner: Jubair
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, token } from '@/lib/api';
import {
  getAccountSummary,
  type AccountSummary,
} from '@/lib/account-summary-api';

const num2 = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const whole = new Intl.NumberFormat('en-IN');

const bdt = (v: number) => `BDT ${num2.format(v)}`;
const signedBdt = (v: number) => `${v > 0 ? '+' : ''}BDT ${num2.format(v)}`;

export function SummaryView() {
  const router = useRouter();
  const [summary, setSummary] = useState<AccountSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token.get()) {
      router.replace('/login');
      return;
    }

    let cancelled = false;
    getAccountSummary()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace('/login');
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Failed to load account summary',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  if (error) {
    return (
      <div className="mx-auto max-w-5xl p-4">
        <div className="rounded-xl border border-danger-border bg-danger-bg p-5 text-sm text-danger">
          {error}
        </div>
      </div>
    );
  }

  if (!summary) {
    return (
      <div className="mx-auto max-w-5xl p-4 text-sm text-muted">
        Loading account summary…
      </div>
    );
  }

  const totalAssets = Math.max(
    summary.ledgerBalance +
      summary.marginableMarketValue +
      summary.nonMarginableMarketValue,
    0,
  );
  const cashPct =
    totalAssets > 0 ? (summary.ledgerBalance / totalAssets) * 100 : 100;
  const marginablePct =
    totalAssets > 0 ? (summary.marginableMarketValue / totalAssets) * 100 : 0;
  const nonMarginablePct =
    totalAssets > 0
      ? (summary.nonMarginableMarketValue / totalAssets) * 100
      : 0;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Account Summary &amp; Portfolio Equity
          </h1>
          <p className="text-sm text-muted">
            Consolidated view of your equity, marginable securities, cash
            balances, and purchasing power.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Link
            href="/portfolio"
            className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm text-foreground hover:bg-surface-muted"
          >
            Holdings
          </Link>
          <Link
            href="/portfolio/pnl"
            className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-sm text-foreground hover:bg-surface-muted"
          >
            P/L Analysis
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
          >
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Primary Equity & Debt Cards */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h2 className="mb-4 text-base font-semibold text-foreground">
          Equity &amp; Margin Status
        </h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Equity"
            value={bdt(summary.totalEquity)}
            sub="Ledger balance + market value"
          />
          <StatCard
            label="Marginable Equity"
            value={bdt(summary.marginableEquity)}
            sub={`${summary.marginableCount} marginable ${summary.marginableCount === 1 ? 'stock' : 'stocks'}`}
          />
          <StatCard
            label="Margin Debt"
            value={bdt(summary.debt)}
            sub="Margin loans not active"
          />
          <StatCard
            label="Debt Ratio"
            value={`${num2.format(summary.debtRatio)}%`}
            sub="Debt / Total Equity"
          />
        </dl>
      </section>

      {/* Wallet & Buying Power */}
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">
            Wallet &amp; Buying Power
          </h2>
          <Link
            href="/wallet"
            className="text-sm text-link hover:underline print:hidden"
          >
            Manage wallet &rarr;
          </Link>
        </div>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard
            label="Ledger Balance"
            value={bdt(summary.ledgerBalance)}
            sub="Settled cash balance"
          />
          <StatCard
            label="Available Balance"
            value={bdt(summary.availableBalance)}
            sub="Withdrawable & tradable cash"
          />
          <StatCard
            label="Purchase Power"
            value={bdt(summary.purchasePower)}
            sub="Maximum buy capacity"
          />
        </dl>
      </section>

      {/* Equity Composition Bar + Performance Snapshot */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h2 className="text-base font-semibold text-foreground">
            Equity Composition
          </h2>
          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-surface-muted">
            {cashPct > 0 && (
              <div
                style={{ width: `${cashPct}%` }}
                className="bg-primary"
                title={`Cash: ${num2.format(cashPct)}%`}
              />
            )}
            {marginablePct > 0 && (
              <div
                style={{ width: `${marginablePct}%` }}
                className="bg-emerald-500"
                title={`Marginable Securities: ${num2.format(marginablePct)}%`}
              />
            )}
            {nonMarginablePct > 0 && (
              <div
                style={{ width: `${nonMarginablePct}%` }}
                className="bg-amber-500"
                title={`Non-Marginable Securities: ${num2.format(nonMarginablePct)}%`}
              />
            )}
          </div>
          <ul className="space-y-2 text-sm">
            <LegendRow
              dotClass="bg-primary"
              label="Cash (Ledger Balance)"
              amount={bdt(summary.ledgerBalance)}
              pct={cashPct}
            />
            <LegendRow
              dotClass="bg-emerald-500"
              label={`Marginable Securities (${summary.marginableCount})`}
              amount={bdt(summary.marginableMarketValue)}
              pct={marginablePct}
            />
            <LegendRow
              dotClass="bg-amber-500"
              label={`Non-Marginable Securities (${summary.nonMarginableCount})`}
              amount={bdt(summary.nonMarginableMarketValue)}
              pct={nonMarginablePct}
            />
          </ul>
        </div>

        <div className="space-y-4 rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h2 className="text-base font-semibold text-foreground">
            Performance Snapshot
          </h2>
          <dl className="grid grid-cols-2 gap-3">
            <StatCard
              label="Holdings Market Value"
              value={bdt(summary.totalMarketValue)}
            />
            <StatCard label="Total Cost Basis" value={bdt(summary.totalCost)} />
            <StatCard
              label="Unrealized P/L"
              value={signedBdt(summary.unrealizedPnl)}
              tone={
                summary.unrealizedPnl > 0
                  ? 'success'
                  : summary.unrealizedPnl < 0
                    ? 'danger'
                    : undefined
              }
            />
            <StatCard
              label="Realized P/L"
              value={signedBdt(summary.realizedPnl)}
              tone={
                summary.realizedPnl > 0
                  ? 'success'
                  : summary.realizedPnl < 0
                    ? 'danger'
                    : undefined
              }
            />
          </dl>
          <p className="text-xs text-muted">
            Overall portfolio return:{' '}
            <span
              className={`font-semibold tabular-nums ${
                summary.returnPct > 0
                  ? 'text-success'
                  : summary.returnPct < 0
                    ? 'text-danger'
                    : 'text-foreground'
              }`}
            >
              {summary.returnPct > 0 ? '+' : ''}
              {num2.format(summary.returnPct)}%
            </span>
          </p>
        </div>
      </section>

      {/* Holdings Marginability Breakdown */}
      <section className="overflow-hidden rounded-xl border border-border bg-surface">
        <div className="border-b border-border bg-surface-muted px-5 py-3">
          <h2 className="text-base font-semibold text-foreground">
            Holdings Marginability &amp; Equity Weight ({summary.holdingsCount})
          </h2>
        </div>

        {summary.holdings.length === 0 ? (
          <p className="p-5 text-sm text-muted">
            You have no open holdings yet. Your full equity is currently held in
            cash.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted text-xs text-muted">
                <tr>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Margin Status</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3 text-right">Market Value</th>
                  <th className="px-4 py-3 text-right">Unrealized P/L</th>
                  <th className="px-4 py-3 text-right">Equity Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {summary.holdings.map((h) => {
                  const pnlTone =
                    h.unrealizedPnl > 0
                      ? 'text-success'
                      : h.unrealizedPnl < 0
                        ? 'text-danger'
                        : 'text-muted';

                  return (
                    <tr key={h.symbol} className="hover:bg-surface-muted">
                      <td className="px-4 py-3">
                        <Link
                          href={`/companies/${h.symbol}`}
                          className="font-mono font-semibold text-link hover:underline"
                        >
                          {h.symbol}
                        </Link>
                        <p className="max-w-[200px] truncate text-xs text-muted">
                          {h.name}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium ${
                            h.marginable
                              ? 'border-success-border bg-success-bg text-success'
                              : 'border-border bg-surface-muted text-muted'
                          }`}
                        >
                          {h.marginable ? 'Marginable' : 'Non-Marginable'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-foreground">
                        {whole.format(h.quantity)}
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-foreground">
                        {bdt(h.marketValue)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-medium ${pnlTone}`}
                      >
                        {signedBdt(h.unrealizedPnl)}
                      </td>
                      <td className="px-4 py-3 text-right text-muted">
                        {num2.format(h.weightPct)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default SummaryView;

function StatCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'success' | 'danger';
}) {
  const toneClass =
    tone === 'success'
      ? 'text-success'
      : tone === 'danger'
        ? 'text-danger'
        : 'text-foreground';

  return (
    <div className="rounded-lg border border-border bg-surface-muted p-3.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 text-lg font-bold tabular-nums ${toneClass}`}>
        {value}
      </dd>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

function LegendRow({
  dotClass,
  label,
  amount,
  pct,
}: {
  dotClass: string;
  label: string;
  amount: string;
  pct: number;
}) {
  return (
    <li className="flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-muted">
        <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotClass}`} />
        {label}
      </span>
      <span className="font-medium tabular-nums text-foreground">
        {amount}{' '}
        <span className="text-xs font-normal text-muted">
          ({num2.format(pct)}%)
        </span>
      </span>
    </li>
  );
}