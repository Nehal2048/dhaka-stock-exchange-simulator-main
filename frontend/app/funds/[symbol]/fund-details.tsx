"use client";

import { useEffect, useState } from "react";
import { FundDetails, FundNav, fundsApi } from "../../../lib/funds-api";

const PERIODS = [
  { days: 30, label: "1M" },
  { days: 90, label: "3M" },
  { days: 180, label: "6M" },
  { days: 365, label: "1Y" },
  { days: 1095, label: "3Y" },
];

function formatCurrency(value: number | null) {
  return value === null ? "—" : `৳${value.toFixed(2)}`;
}

function formatPercent(value: number | null, signed = false) {
  if (value === null) return "—";
  const prefix = signed && value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(2)}%`;
}

function NavHistoryChart({ history }: { history: FundNav[] }) {
  if (history.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-border bg-background text-sm text-muted">
        No NAV history available for this period.
      </div>
    );
  }

  const width = 760;
  const height = 240;
  const pad = { top: 20, right: 16, bottom: 32, left: 56 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const navValues = history.map((h) => h.nav);
  const rawMin = Math.min(...navValues);
  const rawMax = Math.max(...navValues);
  const buffer = rawMax === rawMin ? Math.max(rawMax * 0.05, 0.5) : (rawMax - rawMin) * 0.1;
  const minNav = rawMin - buffer;
  const maxNav = rawMax + buffer;
  const range = maxNav - minNav;

  const xFor = (i: number) =>
    history.length === 1
      ? pad.left + innerW / 2
      : pad.left + (i / (history.length - 1)) * innerW;

  const yFor = (val: number) =>
    pad.top + innerH - ((val - minNav) / range) * innerH;

  const linePoints = history
    .map((point, idx) => `${xFor(idx).toFixed(1)},${yFor(point.nav).toFixed(1)}`)
    .join(" ");

  const areaPoints = `${xFor(0).toFixed(1)},${(pad.top + innerH).toFixed(1)} ${linePoints} ${xFor(
    history.length - 1
  ).toFixed(1)},${(pad.top + innerH).toFixed(1)}`;

  const yTicks = [maxNav, (maxNav + minNav) / 2, minNav];
  const firstDate = history[0].date;
  const lastDate = history[history.length - 1].date;
  const midDate =
    history.length > 2 ? history[Math.floor(history.length / 2)].date : null;

  return (
    <div className="w-full overflow-hidden rounded-lg border border-border bg-background p-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-60 w-full"
        role="img"
        aria-label="NAV historical performance chart"
      >
        <defs>
          <linearGradient id="navAreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.25" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {yTicks.map((tick, idx) => {
          const y = yFor(tick);
          return (
            <g key={idx}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="4 4"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-muted text-[11px]"
              >
                ৳{tick.toFixed(2)}
              </text>
            </g>
          );
        })}

        {history.length > 1 && (
          <polygon points={areaPoints} fill="url(#navAreaFill)" />
        )}

        {history.length > 1 ? (
          <polyline
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={linePoints}
          />
        ) : (
          <circle
            cx={xFor(0)}
            cy={yFor(history[0].nav)}
            r="4"
            fill="var(--primary)"
          />
        )}

        <text
          x={pad.left}
          y={height - 8}
          textAnchor="start"
          className="fill-muted text-[11px]"
        >
          {firstDate}
        </text>
        {midDate && (
          <text
            x={pad.left + innerW / 2}
            y={height - 8}
            textAnchor="middle"
            className="fill-muted text-[11px]"
          >
            {midDate}
          </text>
        )}
        <text
          x={width - pad.right}
          y={height - 8}
          textAnchor="end"
          className="fill-muted text-[11px]"
        >
          {lastDate}
        </text>
      </svg>
    </div>
  );
}

export function FundDetailsView({ symbol }: { symbol: string }) {
  const [days, setDays] = useState(365);
  const [fund, setFund] = useState<FundDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadFund() {
      setLoading(true);
      setError("");
      try {
        const data = await fundsApi.getOne(symbol, days);
        if (!cancelled) setFund(data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load fund details."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadFund();
    return () => {
      cancelled = true;
    };
  }, [symbol, days]);

  if (loading && !fund) {
    return <p className="text-sm text-muted">Loading {symbol}…</p>;
  }

  if (error) {
    return (
      <div className="rounded-xl border border-danger-border bg-danger-bg p-4 text-sm text-danger">
        {error}
      </div>
    );
  }

  if (!fund) return null;

  const isDiscount = fund.discountPct !== null && fund.discountPct < 0;
  const isPremium = fund.discountPct !== null && fund.discountPct > 0;
  const returnPositive = fund.returnPct !== null && fund.returnPct >= 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">
              {fund.symbol}
            </h1>
            <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-muted">
              {fund.type === "etf" ? "ETF" : "Mutual Fund"}
            </span>
          </div>
          <p className="mt-1 text-base text-foreground">{fund.name}</p>
          {fund.manager && (
            <p className="mt-0.5 text-sm text-muted">
              Managed by {fund.manager}
            </p>
          )}
        </div>
      </div>

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Latest NAV</div>
          <div className="mt-1 font-mono text-xl font-semibold">
            {formatCurrency(fund.nav)}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Market Price</div>
          <div className="mt-1 font-mono text-xl font-semibold">
            {formatCurrency(fund.marketPrice)}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">
            {isDiscount ? "Discount to NAV" : isPremium ? "Premium to NAV" : "vs. NAV"}
          </div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${
              isDiscount
                ? "text-emerald-600 dark:text-emerald-400"
                : isPremium
                ? "text-danger"
                : "text-foreground"
            }`}
          >
            {formatPercent(fund.discountPct, true)}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">NAV Return ({days}d)</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${
              fund.returnPct === null
                ? "text-muted"
                : returnPositive
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-danger"
            }`}
          >
            {formatPercent(fund.returnPct, true)}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Expense Ratio</div>
          <div className="mt-1 font-mono text-xl font-semibold">
            {formatPercent(fund.expenseRatio)}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">NAV History</h2>
            <p className="text-xs text-muted">
              Historical net asset value per unit over the selected window.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-border bg-background p-1">
            {PERIODS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setDays(p.days)}
                disabled={loading}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  days === p.days
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <NavHistoryChart history={fund.history} />
      </section>

      {fund.history.length > 0 && (
        <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-semibold">Recent NAV Records</h2>
          <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="sticky top-0 bg-surface-muted text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 text-right font-medium">NAV (৳)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...fund.history].reverse().map((row) => (
                  <tr key={row.date} className="hover:bg-surface-muted/50">
                    <td className="px-4 py-2 font-mono text-xs text-muted">
                      {row.date}
                    </td>
                    <td className="px-4 py-2 text-right font-mono">
                      ৳{row.nav.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}