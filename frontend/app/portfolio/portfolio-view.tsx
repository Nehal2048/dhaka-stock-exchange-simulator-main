"use client";

// Feature 8: Portfolio and Holdings Management · Owner: Nehal · Sprint 2
// API calls: lib/portfolio-api.ts · UML Portfolio + Holding.
// Per holding: quantity, saleable quantity, average cost, total cost, market rate,
// market value, unrealized P/L and marginability; plus the portfolio totals.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@/lib/api";
import { portfolioApi, type Holding, type Portfolio } from "@/lib/portfolio-api";
import { money } from "@/lib/trade-api";
import { ProfileShell, card } from "../profile/profile-shell";

type SortKey = "symbol" | "quantity" | "totalCost" | "marketValue" | "unrealizedPnl";

const whole = (v: number) => v.toLocaleString("en-IN");
const price = (v: number) =>
  v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
const percent = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
const tone = (v: number | null) =>
  v === null || v === 0 ? "" : v > 0 ? "text-success" : "text-danger";

export function PortfolioView() {
  return (
    <ProfileShell
      title="Portfolio"
      description="Your holdings, their market value and your overall position."
    >
      {() => <PortfolioContent />}
    </ProfileShell>
  );
}

function PortfolioContent() {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [error, setError] = useState<{ message: string; mfa: boolean } | null>(null);

  useEffect(() => {
    portfolioApi
      .getPortfolio()
      .then(setPortfolio)
      .catch((e: unknown) =>
        setError({
          message: e instanceof Error ? e.message : "Portfolio is unavailable",
          mfa: e instanceof ApiError && e.message.startsWith("WALLET_MFA_REQUIRED"),
        }),
      );
  }, []);

  if (error)
    return (
      <section className={card}>
        {error.mfa ? (
          <p className="text-sm text-muted">
            Your portfolio is protected by your authenticator.{" "}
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
  if (!portfolio) return <p className="text-sm text-muted">Loading your portfolio…</p>;

  return (
    <>
      <Summary p={portfolio} />
      <HoldingsTable holdings={portfolio.holdings} totals={portfolio} />
    </>
  );
}

function Summary({ p }: { p: Portfolio }) {
  const unrealizedPct = p.totalCost ? (p.unrealizedPnl / p.totalCost) * 100 : 0;
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat
        label="Total equity"
        value={money(p.totalEquity)}
        hint={`Shares ${money(p.marketValue)} + cash ${money(p.cashBalance)}`}
      />
      <Stat label="Market value" value={money(p.marketValue)} hint={`Cost ${money(p.totalCost)}`} />
      <Stat
        label="Unrealized P/L"
        value={signed(p.unrealizedPnl)}
        hint={`${percent(unrealizedPct)} on shares you hold`}
        className={tone(p.unrealizedPnl)}
      />
      <Stat
        label="Realized P/L"
        value={signed(p.realizedPnl)}
        hint="from sales, after commission"
        className={tone(p.realizedPnl)}
      />
      <Stat
        label="Total return"
        value={percent(p.returnPct)}
        hint="realized + unrealized ÷ cost"
        className={tone(p.returnPct)}
      />
      <Stat
        label="Marginable equity"
        value={money(p.marginableEquity)}
        hint="value of marginable shares"
      />
      <Stat label="Companies held" value={whole(p.holdings.length)} />
      <Stat label="Cash balance" value={money(p.cashBalance)} hint="wallet ledger balance" />
    </dl>
  );
}

function HoldingsTable({ holdings, totals }: { holdings: Holding[]; totals: Portfolio }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: "marketValue",
    desc: true,
  });

  const rows = useMemo(() => {
    const value = (h: Holding) => {
      switch (sort.key) {
        case "symbol":
          return h.symbol;
        case "marketValue":
          return h.marketValue ?? h.totalCost;
        case "unrealizedPnl":
          return h.unrealizedPnl ?? 0;
        default:
          return h[sort.key];
      }
    };
    return [...holdings].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      const order = typeof x === "string" ? x.localeCompare(y as string) : x - (y as number);
      return sort.desc ? -order : order;
    });
  }, [holdings, sort]);

  const toggle = (key: SortKey) =>
    setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== "symbol" }));

  if (holdings.length === 0)
    return (
      <section className={card}>
        <h2 className="mb-2 text-lg font-semibold">Holdings</h2>
        <p className="text-sm text-muted">
          You don&apos;t own any shares yet.{" "}
          <Link href="/companies" className="text-link hover:underline">
            Browse companies
          </Link>{" "}
          and use the Trade box on a company&apos;s page.
        </p>
      </section>
    );

  return (
    <section className={card}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Holdings</h2>
        <Link href="/trades" className="text-sm text-link hover:underline">
          Trade history →
        </Link>
      </div>
      <div className="-mx-5 overflow-x-auto sm:-mx-6">
        <table className="w-full min-w-[56rem] text-sm">
          <thead className="bg-surface-muted text-left text-xs text-muted">
            <tr>
              <SortTh k="symbol" sort={sort} onSort={toggle}>Company</SortTh>
              <SortTh k="quantity" sort={sort} onSort={toggle}>Quantity</SortTh>
              <th className="px-3 py-3 text-right font-medium">Saleable</th>
              <th className="px-3 py-3 text-right font-medium">Avg cost</th>
              <SortTh k="totalCost" sort={sort} onSort={toggle}>Total cost</SortTh>
              <th className="px-3 py-3 text-right font-medium">Market rate</th>
              <SortTh k="marketValue" sort={sort} onSort={toggle}>Market value</SortTh>
              <SortTh k="unrealizedPnl" sort={sort} onSort={toggle}>Unrealized P/L</SortTh>
              <th className="px-3 py-3 font-medium">Marginable</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((h) => {
              const pnlPct =
                h.unrealizedPnl === null || h.totalCost === 0
                  ? null
                  : (h.unrealizedPnl / h.totalCost) * 100;
              return (
                <tr key={h.symbol} className="hover:bg-surface-muted">
                  <td className="px-3 py-3">
                    <Link
                      href={`/companies/${encodeURIComponent(h.symbol)}`}
                      className="font-medium text-link hover:underline"
                    >
                      {h.symbol}
                    </Link>
                    {h.name && (
                      <p className="max-w-[14rem] truncate text-xs text-muted">{h.name}</p>
                    )}
                  </td>
                  <Num>{whole(h.quantity)}</Num>
                  <Num className={h.saleableQuantity < h.quantity ? "text-muted" : ""}>
                    {whole(h.saleableQuantity)}
                  </Num>
                  <Num>{price(h.averageCost)}</Num>
                  <Num>{price(h.totalCost)}</Num>
                  <Num>{h.lastPrice === null ? "—" : price(h.lastPrice)}</Num>
                  <Num>{h.marketValue === null ? "—" : price(h.marketValue)}</Num>
                  <Num className={tone(h.unrealizedPnl)}>
                    {h.unrealizedPnl === null ? (
                      "—"
                    ) : (
                      <>
                        {signed(h.unrealizedPnl)}
                        {pnlPct !== null && (
                          <span className="block text-xs">{percent(pnlPct)}</span>
                        )}
                      </>
                    )}
                  </Num>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        h.marginable
                          ? "bg-success-bg text-success"
                          : "bg-surface-muted text-muted"
                      }`}
                    >
                      {h.marginable ? "Marginable" : "Non-marginable"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-border-strong font-semibold">
            <tr>
              <td className="px-3 py-3">Total</td>
              <td colSpan={3} />
              <Num>{price(totals.totalCost)}</Num>
              <td />
              <Num>{price(totals.marketValue)}</Num>
              <Num className={tone(totals.unrealizedPnl)}>{signed(totals.unrealizedPnl)}</Num>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        Amounts in BDT. Average cost includes the buy commission. Shares bought today
        may not be saleable yet. Market rate is the latest closing price.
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
      className={`px-3 py-3 ${k === "symbol" ? "" : "text-right"}`}
      aria-sort={sort.key === k ? (sort.desc ? "descending" : "ascending") : undefined}
    >
      <button onClick={() => onSort(k)} className="font-medium hover:text-foreground">
        {children}
        {sort.key === k ? (sort.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );
}

function Num({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <td className={`whitespace-nowrap px-3 py-3 text-right tabular-nums ${className}`}>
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
      <dd className={`mt-1 text-xl font-semibold tabular-nums ${className}`}>{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
    </div>
  );
}
