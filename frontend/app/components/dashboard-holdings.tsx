"use client";

// Dashboard "My holdings" · Feature 8 (Portfolio and Holdings) · Owner: Nehal
// A short summary of the companies the user owns, from GET /api/portfolio.
// The full table is on /portfolio.
import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { portfolioApi } from "@/lib/portfolio-api";
import { money } from "@/lib/trade-api";

interface Row {
  symbol: string;
  name: string | null;
  quantity: number;
  cost: number;
  value: number | null;
  pnl: number | null;
  pnlPct: number | null;
}

type State =
  | { status: "loading" }
  | { status: "mfa" }
  | { status: "error" }
  | { status: "ready"; rows: Row[]; realized: number };

const MAX_ROWS = 5;
const qty = new Intl.NumberFormat("en-IN");
const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
const pct = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
const tone = (v: number | null) =>
  v === null || v === 0 ? "text-muted" : v > 0 ? "text-success" : "text-danger";

export function DashboardHoldings() {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    portfolioApi
      .getPortfolio()
      .then((p) =>
        setState({
          status: "ready",
          rows: p.holdings.map((h) => ({
            symbol: h.symbol,
            name: h.name,
            quantity: h.quantity,
            cost: h.totalCost,
            value: h.marketValue,
            pnl: h.unrealizedPnl,
            pnlPct:
              h.unrealizedPnl === null || h.totalCost === 0
                ? null
                : (h.unrealizedPnl / h.totalCost) * 100,
          })),
          realized: p.realizedPnl,
        }),
      )
      .catch((err: unknown) =>
        setState(
          err instanceof ApiError &&
            err.message.startsWith("WALLET_MFA_REQUIRED")
            ? { status: "mfa" }
            : { status: "error" },
        ),
      );
  }, []);

  return (
    <section
      aria-labelledby="dashboard-holdings-heading"
      className="flex flex-col rounded-xl border border-border bg-surface p-4 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="dashboard-holdings-heading" className="text-lg font-semibold">
          My holdings
        </h2>
        <Link href="/portfolio" className="text-sm text-link hover:underline">
          All holdings →
        </Link>
      </div>
      <Body state={state} />
    </section>
  );
}

function Body({ state }: { state: State }) {
  if (state.status === "loading")
    return <p className="text-sm text-muted">Loading your shares…</p>;

  if (state.status === "mfa")
    return (
      <p className="text-sm text-muted">
        Your shares are protected by your authenticator.{" "}
        <Link href="/wallet" className="text-link hover:underline">
          Verify on the wallet page
        </Link>{" "}
        to see them here.
      </p>
    );

  if (state.status === "error")
    return (
      <p className="text-sm text-danger">
        Couldn&apos;t load your holdings. Refresh to try again.
      </p>
    );

  const { rows, realized } = state;
  if (rows.length === 0)
    return (
      <p className="text-sm text-muted">
        You don&apos;t own any shares yet.{" "}
        <Link href="/companies" className="text-link hover:underline">
          Browse companies
        </Link>{" "}
        and use the Trade box on a company&apos;s page.
      </p>
    );

  const invested = rows.reduce((s, r) => s + r.cost, 0);
  const value = rows.reduce((s, r) => s + (r.value ?? r.cost), 0);
  const change = value - invested;
  const changePct = invested ? (change / invested) * 100 : 0;
  const shown = rows.slice(0, MAX_ROWS);

  return (
    <>
      <dl className="grid grid-cols-2 gap-3">
        <Figure label="Current value" value={money(value)} />
        <Figure
          label="Invested"
          value={money(invested)}
          hint="incl. commission"
        />
        <Figure
          label="Value change"
          value={signed(change)}
          hint={pct(changePct)}
          className={tone(change)}
        />
        <Figure
          label="Profit from sales"
          value={signed(realized)}
          hint="realized"
          className={tone(realized)}
        />
      </dl>

      <ul className="mt-4 divide-y divide-border">
        {shown.map((r) => (
          <li
            key={r.symbol}
            className="flex items-center justify-between gap-3 py-2.5"
          >
            <div className="min-w-0">
              <Link
                href={`/companies/${encodeURIComponent(r.symbol)}`}
                className="font-medium text-link hover:underline"
              >
                {r.symbol}
              </Link>
              <p className="truncate text-xs text-muted">
                {qty.format(r.quantity)} shares
                {r.name ? ` · ${r.name}` : ""}
              </p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="text-sm font-medium">
                {r.value === null ? "—" : money(r.value)}
              </p>
              <p className={`text-xs ${tone(r.pnl)}`}>
                {r.pnl === null || r.pnlPct === null
                  ? "No price yet"
                  : `${signed(r.pnl)} (${pct(r.pnlPct)})`}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {rows.length > MAX_ROWS && (
        <p className="mt-2 text-xs text-muted">
          +{rows.length - MAX_ROWS} more ·{" "}
          <Link href="/portfolio" className="text-link hover:underline">
            see all
          </Link>
        </p>
      )}
    </>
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
      <dd className={`mt-0.5 font-semibold tabular-nums ${className}`}>
        {value}
      </dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}
