"use client";

// Feature 10: Portfolio Profit and Loss Analysis · Owner: Nehal · Sprint 3
// API calls: lib/portfolio-api.ts (portfolioApi.getPnl) · UML Portfolio + Holding + PnlPoint.
// Shows: realized and unrealized P/L, P/L %, total securities cost and market value,
// P/L per company (including companies sold completely) and a P/L-over-time chart.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  portfolioApi,
  type CompanyPnl,
  type PnlReport,
} from "@/lib/portfolio-api";
import { money } from "@/lib/trade-api";
import { ProfileShell, card } from "../../profile/profile-shell";
import { PnlChart } from "./pnl-chart";

const RANGES = [
  { label: "1M", days: 30 },
  { label: "3M", days: 91 },
  { label: "6M", days: 182 },
  { label: "1Y", days: 365 },
];

type SortKey = "totalPnl" | "realizedPnl" | "unrealizedPnl" | "invested";

const whole = (v: number) => v.toLocaleString("en-IN");
const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
const percent = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
const tone = (v: number | null) =>
  v === null || v === 0 ? "" : v > 0 ? "text-success" : "text-danger";

export function PnlView() {
  return (
    <ProfileShell
      title="P/L analysis"
      description="Your realized and unrealized profit and loss, per company and over time."
    >
      {() => <PnlContent />}
    </ProfileShell>
  );
}

function PnlContent() {
  const [days, setDays] = useState(91);
  const [report, setReport] = useState<PnlReport | null>(null);
  const [error, setError] = useState<{ message: string; mfa: boolean } | null>(
    null,
  );

  useEffect(() => {
    let current = true;
    portfolioApi
      .getPnl(days)
      .then((r) => current && setReport(r))
      .catch(
        (e: unknown) =>
          current &&
          setError({
            message: e instanceof Error ? e.message : "P/L is unavailable",
            mfa:
              e instanceof ApiError &&
              e.message.startsWith("WALLET_MFA_REQUIRED"),
          }),
      );
    return () => {
      current = false;
    };
  }, [days]);

  if (error)
    return (
      <section className={card}>
        {error.mfa ? (
          <p className="text-sm text-muted">
            Your P/L is protected by your authenticator.{" "}
            <Link href="/wallet" className="text-link hover:underline">
              Verify on the wallet page
            </Link>{" "}
            and come back.
          </p>
        ) : (
          <p className="text-sm text-danger">{error.message}</p>
        )}
      </section>
    );
  if (!report) return <p className="text-sm text-muted">Loading your P/L…</p>;

  if (report.byCompany.length === 0)
    return (
      <section className={card}>
        <h2 className="mb-2 text-lg font-semibold">No trades yet</h2>
        <p className="text-sm text-muted">
          Your profit and loss appears here after your first trade.{" "}
          <Link href="/companies" className="text-link hover:underline">
            Browse companies
          </Link>{" "}
          and use the Trade box on a company&apos;s page.
        </p>
      </section>
    );

  return (
    <>
      <Summary r={report} />
      <section className={card}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Total P/L over time</h2>
            <p className="text-xs text-muted">
              Realized + unrealized, at each trading day&apos;s closing prices
            </p>
          </div>
          <div
            role="group"
            aria-label="Time range"
            className="inline-flex rounded-lg border border-border-strong p-0.5"
          >
            {RANGES.map((r) => (
              <button
                key={r.days}
                type="button"
                aria-pressed={days === r.days}
                onClick={() => setDays(r.days)}
                className={`rounded-md px-3 py-1 text-sm transition ${
                  days === r.days
                    ? "bg-surface-muted font-medium text-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <PnlChart points={report.history} />
      </section>
      <CompanyTable rows={report.byCompany} />
    </>
  );
}

function Summary({ r }: { r: PnlReport }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <Stat
        label="Total P/L"
        value={signed(r.totalPnl)}
        hint={`${percent(r.pnlPct)} return on shares held`}
        className={tone(r.totalPnl)}
      />
      <Stat
        label="Unrealized P/L"
        value={signed(r.unrealizedPnl)}
        hint={`${percent(r.unrealizedPct)} on shares you hold`}
        className={tone(r.unrealizedPnl)}
      />
      <Stat
        label="Realized P/L"
        value={signed(r.realizedPnl)}
        hint={
          r.realizedPct === null
            ? "nothing sold yet"
            : `${percent(r.realizedPct)} on shares you sold`
        }
        className={tone(r.realizedPnl)}
      />
      <Stat
        label="Total securities cost"
        value={money(r.totalCost)}
        hint="cost of the shares you hold"
      />
      <Stat
        label="Total market value"
        value={money(r.marketValue)}
        hint="at the latest closing prices"
      />
      <Stat
        label="Commission paid"
        value={money(r.commission)}
        hint={`on ${money(r.invested)} invested in total`}
      />
    </dl>
  );
}

function CompanyTable({ rows }: { rows: CompanyPnl[] }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: "totalPnl",
    desc: true,
  });
  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const order = (a[sort.key] ?? 0) - (b[sort.key] ?? 0);
        return sort.desc ? -order : order;
      }),
    [rows, sort],
  );
  const toggle = (key: SortKey) =>
    setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }));

  return (
    <section className={card}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">P/L by company</h2>
        <Link href="/portfolio" className="text-sm text-link hover:underline">
          Holdings →
        </Link>
      </div>
      <div className="-mx-5 overflow-x-auto sm:-mx-6">
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="bg-surface-muted text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-3 font-medium">Company</th>
              <th className="px-3 py-3 text-right font-medium">Held</th>
              <SortTh k="invested" sort={sort} onSort={toggle}>
                Invested
              </SortTh>
              <th className="px-3 py-3 text-right font-medium">Cost held</th>
              <th className="px-3 py-3 text-right font-medium">Market value</th>
              <SortTh k="unrealizedPnl" sort={sort} onSort={toggle}>
                Unrealized
              </SortTh>
              <SortTh k="realizedPnl" sort={sort} onSort={toggle}>
                Realized
              </SortTh>
              <SortTh k="totalPnl" sort={sort} onSort={toggle}>
                Total P/L
              </SortTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sorted.map((c) => (
              <tr key={c.symbol} className="hover:bg-surface-muted">
                <td className="px-3 py-3">
                  <Link
                    href={`/companies/${encodeURIComponent(c.symbol)}`}
                    className="font-medium text-link hover:underline"
                  >
                    {c.symbol}
                  </Link>
                  {c.quantity === 0 && (
                    <span className="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-muted">
                      Sold
                    </span>
                  )}
                  {c.name && (
                    <p className="max-w-[14rem] truncate text-xs text-muted">
                      {c.name}
                    </p>
                  )}
                </td>
                <Num>{c.quantity ? whole(c.quantity) : "—"}</Num>
                <Num>{money(c.invested)}</Num>
                <Num>{c.quantity ? money(c.totalCost) : "—"}</Num>
                <Num>
                  {!c.quantity
                    ? "—"
                    : c.marketValue === null
                      ? "No price"
                      : money(c.marketValue)}
                </Num>
                <Num className={tone(c.quantity ? c.unrealizedPnl : null)}>
                  {!c.quantity || c.unrealizedPnl === null ? (
                    "—"
                  ) : (
                    <>
                      {signed(c.unrealizedPnl)}
                      {c.unrealizedPct !== null && (
                        <span className="block text-xs">
                          {percent(c.unrealizedPct)}
                        </span>
                      )}
                    </>
                  )}
                </Num>
                <Num className={tone(c.realizedPnl)}>
                  {c.realizedPnl ? signed(c.realizedPnl) : "—"}
                </Num>
                <Num className={`font-medium ${tone(c.totalPnl)}`}>
                  {signed(c.totalPnl)}
                  {c.pnlPct !== null && (
                    <span className="block text-xs font-normal">
                      {percent(c.pnlPct)} of invested
                    </span>
                  )}
                </Num>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        Amounts in BDT, including commission. Invested is everything you bought;
        realized P/L comes from sales; unrealized P/L is on the shares you still
        hold, at the latest closing price.
      </p>
    </section>
  );
}

function SortTh({
  k,
  sort,
  onSort,
  children,
}: {
  k: SortKey;
  sort: { key: SortKey; desc: boolean };
  onSort: (k: SortKey) => void;
  children: string;
}) {
  return (
    <th
      className="px-3 py-3 text-right"
      aria-sort={
        sort.key === k ? (sort.desc ? "descending" : "ascending") : undefined
      }
    >
      <button
        onClick={() => onSort(k)}
        className="font-medium hover:text-foreground"
      >
        {children}
        {sort.key === k ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );
}

function Num({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <td
      className={`whitespace-nowrap px-3 py-3 text-right tabular-nums ${className}`}
    >
      {children}
    </td>
  );
}

function Stat({
  label,
  value,
  hint,
  className = "",
}: {
  label: string;
  value: string;
  hint?: string;
  className?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 text-xl font-semibold tabular-nums ${className}`}>
        {value}
      </dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
    </div>
  );
}
