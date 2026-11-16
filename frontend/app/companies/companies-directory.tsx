"use client";

// Feature 3: Listed Companies Directory · Owner: Tahmid · Sprint 1
// Each symbol links to /companies/[symbol], which is Jubair's page (Feature 5).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, token, type Company, type User } from "@/lib/api";
import { SiteHeader } from "../components/site-header";
import { money, tradeApi, type Holding, type Trade } from "@/lib/trade-api";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; user: User; companies: Company[] };

// The user's shares (Feature 6). Loaded separately so the market table never waits on it.
type Portfolio =
  | { status: "loading" }
  | { status: "unavailable"; mfa: boolean }
  | { status: "ready"; holdings: Holding[]; trades: Trade[] };

interface Position {
  quantity: number;
  cost: number;
  value: number | null;
  pnl: number | null;
  pnlPct: number | null;
}

const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
const tone = (v: number | null) =>
  v === null || v === 0 ? "" : v > 0 ? "text-success" : "text-danger";

const categoryStyles: Record<Company["category"], string> = {
  A: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  B: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  N: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  Z: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

export function MarketDashboard() {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("");
  const [onlyMine, setOnlyMine] = useState(false);
  const [portfolio, setPortfolio] = useState<Portfolio>({ status: "loading" });

  useEffect(() => {
    if (!token.get()) {
      router.replace("/login");
      return;
    }
    Promise.all([tradeApi.getHoldings(), tradeApi.getTrades()])
      .then(([holdings, trades]) =>
        setPortfolio({ status: "ready", holdings, trades }),
      )
      .catch((err: unknown) =>
        setPortfolio({
          status: "unavailable",
          mfa:
            err instanceof ApiError &&
            err.message.startsWith("WALLET_MFA_REQUIRED"),
        }),
      );
    Promise.all([api.me(), api.companies()])
      .then(([user, companies]) =>
        setState({ status: "ready", user, companies }),
      )
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace("/login");
          return;
        }
        setState({
          status: "error",
          message: err instanceof Error ? err.message : "Something went wrong",
        });
      });
  }, [router]);

  const companies = useMemo(
    () => (state.status === "ready" ? state.companies : []),
    [state],
  );
  const sectors = useMemo(
    () => [...new Set(companies.map((c) => c.sector))].sort(),
    [companies],
  );
  // symbol -> the user's position in that company
  const positions = useMemo(() => {
    const map = new Map<string, Position>();
    if (portfolio.status !== "ready") return map;
    for (const h of portfolio.holdings) {
      const quantity = Number(h.quantity);
      const cost = quantity * Number(h.averageCost);
      const value =
        h.lastPrice === null ? null : quantity * Number(h.lastPrice);
      const pnl = value === null ? null : value - cost;
      map.set(h.symbol, {
        quantity,
        cost,
        value,
        pnl,
        pnlPct: pnl === null || cost === 0 ? null : (pnl / cost) * 100,
      });
    }
    return map;
  }, [portfolio]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companies.filter(
      (c) =>
        (!sector || c.sector === sector) &&
        (!onlyMine || positions.has(c.symbol)) &&
        (!q ||
          c.symbol.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q)),
    );
  }, [companies, query, sector, onlyMine, positions]);

  if (state.status === "loading") {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted">
        Loading market data…
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm text-danger">{state.message}</p>
        <button
          onClick={() => location.reload()}
          className="rounded-lg border border-border-strong px-3 py-1.5 text-sm hover:bg-surface-muted"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader userName={state.user.name} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Listed companies
        </h1>
        <p className="mt-1 text-sm text-muted">
          Reference data for companies on the Dhaka Stock Exchange.
        </p>

        <PortfolioSummary portfolio={portfolio} positions={positions} />

        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Companies" value={companies.length} />
          <Stat label="Sectors" value={sectors.length} />
          <Stat
            label="A category"
            value={companies.filter((c) => c.category === "A").length}
          />
          <Stat
            label="Marginable"
            value={companies.filter((c) => c.marginable).length}
          />
        </dl>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by symbol or name"
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 sm:max-w-xs"
          />
          <select
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="">All sectors</option>
            {sectors.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          {positions.size > 0 && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={onlyMine}
                onChange={(e) => setOnlyMine(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              Show only my shares
            </label>
          )}
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-surface-muted text-left text-xs font-medium uppercase tracking-wide text-muted">
              <tr>
                <Th>Symbol</Th>
                <Th>Company</Th>
                <Th numeric>Your position</Th>
                <Th>Sector</Th>
                <Th>Cat.</Th>
                <Th numeric>Listed</Th>
                <Th numeric>Face value</Th>
                <Th numeric>Shares (mn)</Th>
                <Th numeric>EPS</Th>
                <Th numeric>NAV / share</Th>
                <Th numeric>Last div. %</Th>
                <Th>Margin</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((c) => {
                const p = positions.get(c.symbol);
                return (
                  <tr
                    key={c.symbol}
                    // Companies the user owns get a tinted row and a coloured left edge.
                    className={
                      p
                        ? "bg-primary/[0.07] shadow-[inset_3px_0_0_var(--primary)] hover:bg-primary/[0.12]"
                        : "hover:bg-surface-muted"
                    }
                  >
                    <Td className="font-mono font-semibold">
                      <Link
                        href={`/companies/${c.symbol}`}
                        className="text-link hover:underline"
                      >
                        {c.symbol}
                      </Link>
                      {p && (
                        <span className="ml-2 rounded bg-primary px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
                          Owned
                        </span>
                      )}
                    </Td>
                    <Td>{c.name}</Td>
                    <Td numeric>
                      {p ? (
                        <Link
                          href={`/companies/${c.symbol}#trade`}
                          className="block hover:underline"
                        >
                          <span className="block font-medium">
                            {p.quantity.toLocaleString("en-IN")} shares
                            {p.value !== null && ` · ${money(p.value)}`}
                          </span>
                          {p.pnl !== null && (
                            <span className={`block text-xs ${tone(p.pnl)}`}>
                              {signed(p.pnl)} ({p.pnlPct! > 0 ? "+" : ""}
                              {p.pnlPct!.toFixed(2)}%)
                            </span>
                          )}
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </Td>
                    <Td className="text-muted">{c.sector}</Td>
                    <Td>
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold ${categoryStyles[c.category]}`}
                      >
                        {c.category}
                      </span>
                    </Td>
                    <Td numeric>{c.listing_year}</Td>
                    <Td numeric>{number.format(c.face_value)}</Td>
                    <Td numeric>{number.format(c.shares_outstanding_mn)}</Td>
                    <Td numeric className={c.eps < 0 ? "text-danger" : ""}>
                      {number.format(c.eps)}
                    </Td>
                    <Td numeric>{number.format(c.nav_per_share)}</Td>
                    <Td numeric>{number.format(c.last_dividend_pct)}</Td>
                    <Td>{c.marginable ? "Yes" : "No"}</Td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td
                    colSpan={12}
                    className="px-4 py-10 text-center text-muted"
                  >
                    {companies.length === 0
                      ? "No companies in the database yet."
                      : onlyMine
                        ? "You don't own shares in any company matching these filters."
                        : "No companies match your filters."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

// "Your portfolio" cards: shown only when the user owns shares.
function PortfolioSummary({
  portfolio,
  positions,
}: {
  portfolio: Portfolio;
  positions: Map<string, Position>;
}) {
  if (portfolio.status === "loading") return null;
  if (portfolio.status === "unavailable") {
    return portfolio.mfa ? (
      <p className="mt-6 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
        Your shares are protected by your authenticator.{" "}
        <Link href="/wallet" className="text-link hover:underline">
          Verify on the wallet page
        </Link>{" "}
        to see your portfolio here.
      </p>
    ) : null;
  }
  if (positions.size === 0) return null;

  const all = [...positions.values()];
  const invested = all.reduce((s, p) => s + p.cost, 0);
  const value = all.reduce((s, p) => s + (p.value ?? p.cost), 0);
  const unrealized = value - invested;
  const realized = portfolio.trades.reduce(
    (s, t) => s + Number(t.realizedPnl ?? 0),
    0,
  );
  const pct = invested ? (unrealized / invested) * 100 : 0;

  return (
    <section
      aria-labelledby="portfolio-heading"
      className="mt-6 rounded-xl border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="portfolio-heading" className="font-semibold">
          Your portfolio · {positions.size}{" "}
          {positions.size === 1 ? "company" : "companies"}
        </h2>
        <Link href="/trades" className="text-sm text-link hover:underline">
          Holdings &amp; trade history →
        </Link>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Figure label="Current value" value={money(value)} />
        <Figure
          label="Invested"
          value={money(invested)}
          hint="incl. commission"
        />
        <Figure
          label="Value change"
          value={signed(unrealized)}
          hint={`${pct > 0 ? "+" : ""}${pct.toFixed(2)}% on shares you hold`}
          className={tone(unrealized)}
        />
        <Figure
          label="Profit from sales"
          value={signed(realized)}
          hint="realized, after commission"
          className={tone(realized)}
        />
      </dl>
    </section>
  );
}

function Figure({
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
    <div className="rounded-lg bg-surface-muted px-3 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 text-lg font-semibold tabular-nums ${className}`}>
        {value}
      </dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Th({
  children,
  numeric,
}: {
  children: React.ReactNode;
  numeric?: boolean;
}) {
  return (
    <th className={`px-4 py-3 ${numeric ? "text-right" : ""}`}>{children}</th>
  );
}

function Td({
  children,
  numeric,
  className = "",
}: {
  children: React.ReactNode;
  numeric?: boolean;
  className?: string;
}) {
  return (
    <td
      className={`whitespace-nowrap px-4 py-3 ${numeric ? "text-right tabular-nums" : ""} ${className}`}
    >
      {children}
    </td>
  );
}
