"use client";

// Feature 12: Personal Watchlist Page · Owner: Jubair
// Same layout and columns as the Companies table (app/companies/companies-directory.tsx),
// plus the latest price, today's change and when the stock was added.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, ApiError, token, type User } from "@/lib/api";
import { money, tradeApi } from "@/lib/trade-api";
import {
  getWatchlist,
  removeFromWatchlist,
  type WatchlistEntry,
} from "@/lib/watchlist-api";
import { SiteHeader } from "../components/site-header";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; user: User; items: WatchlistEntry[] };

interface Position {
  quantity: number;
  value: number | null;
  pnl: number | null;
  pnlPct: number | null;
}

const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const price = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const whole = new Intl.NumberFormat("en-IN");
const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
const tone = (v: number | null) =>
  v === null || v === 0 ? "text-muted" : v > 0 ? "text-success" : "text-danger";
const show = (v: number | null) => (v === null ? "—" : number.format(v));

const categoryStyles: Record<string, string> = {
  A: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  B: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  N: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  Z: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

export default function WatchlistPage() {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [positions, setPositions] = useState<Map<string, Position>>(new Map());
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!token.get()) {
      router.replace("/login");
      return;
    }
    Promise.all([api.me(), getWatchlist()])
      .then(([user, items]) => setState({ status: "ready", user, items }))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace("/login");
          return;
        }
        setState({
          status: "error",
          message: err instanceof Error ? err.message : "Could not load watchlist",
        });
      });
    // The user's shares, for the "Your position" column. Optional: it needs the wallet
    // authenticator check, so the table simply shows "—" if it isn't available.
    tradeApi
      .getHoldings()
      .then((holdings) => {
        const map = new Map<string, Position>();
        for (const h of holdings) {
          const quantity = Number(h.quantity);
          const cost = quantity * Number(h.averageCost);
          const value = h.lastPrice === null ? null : quantity * Number(h.lastPrice);
          const pnl = value === null ? null : value - cost;
          map.set(h.symbol, {
            quantity,
            value,
            pnl,
            pnlPct: pnl === null || cost === 0 ? null : (pnl / cost) * 100,
          });
        }
        setPositions(map);
      })
      .catch(() => {});
  }, [router]);

  const items = useMemo(
    () => (state.status === "ready" ? state.items : []),
    [state],
  );
  const sectors = useMemo(
    () => [...new Set(items.map((i) => i.sector))].sort(),
    [items],
  );
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(
      (i) =>
        (!sector || i.sector === sector) &&
        (!q ||
          i.symbol.toLowerCase().includes(q) ||
          i.name.toLowerCase().includes(q)),
    );
  }, [items, query, sector]);
  const sessionDate = useMemo(
    () =>
      items
        .map((i) => i.sessionDate)
        .filter((d): d is string => !!d)
        .sort()
        .at(-1) ?? null,
    [items],
  );

  async function remove(symbol: string) {
    setRemoving(symbol);
    setActionError(null);
    try {
      await removeFromWatchlist(symbol);
      setState((s) =>
        s.status === "ready"
          ? { ...s, items: s.items.filter((i) => i.symbol !== symbol) }
          : s,
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : `Could not remove ${symbol}`);
    } finally {
      setRemoving(null);
    }
  }

  if (state.status === "loading") {
    return (
      <div className="flex flex-1 flex-col bg-background">
        <SiteHeader />
        <p className="flex flex-1 items-center justify-center text-sm text-muted">
          Loading your watchlist…
        </p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex flex-1 flex-col bg-background">
        <SiteHeader />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
          <p className="text-sm text-danger">{state.message}</p>
          <button
            onClick={() => window.location.reload()}
            className="rounded-lg border border-border-strong px-3 py-1.5 text-sm font-medium transition hover:bg-surface-muted"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const rising = items.filter((i) => (i.change ?? 0) > 0).length;
  const falling = items.filter((i) => (i.change ?? 0) < 0).length;

  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader userName={state.user.name} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Watchlist</h1>
            <p className="mt-1 text-sm text-muted">
              The stocks you follow, with their latest prices
              {sessionDate && ` (as of ${shortDate.format(new Date(sessionDate))})`}.
            </p>
          </div>
          <Link
            href="/companies"
            className="rounded-lg border border-border-strong px-3 py-1.5 text-sm font-medium transition hover:bg-surface-muted"
          >
            Browse companies
          </Link>
        </div>

        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Watching" value={items.length} />
          <Stat label="Rising today" value={rising} className={rising ? "text-success" : ""} />
          <Stat label="Falling today" value={falling} className={falling ? "text-danger" : ""} />
          <Stat
            label="You own"
            value={items.filter((i) => positions.has(i.symbol)).length}
          />
        </dl>

        {actionError && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger"
          >
            {actionError}
          </p>
        )}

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
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full min-w-[1400px] text-sm">
            <thead className="bg-surface-muted text-left text-xs font-medium uppercase tracking-wide text-muted">
              <tr>
                <Th>Symbol</Th>
                <Th>Company</Th>
                <Th numeric>LTP</Th>
                <Th numeric>Change</Th>
                <Th numeric>Volume</Th>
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
                <Th>Added</Th>
                <Th numeric>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((i) => {
                const p = positions.get(i.symbol);
                const up = (i.change ?? 0) > 0;
                return (
                  <tr
                    key={i.symbol}
                    className={
                      p
                        ? "bg-primary/[0.07] shadow-[inset_3px_0_0_var(--primary)] hover:bg-primary/[0.12]"
                        : "hover:bg-surface-muted"
                    }
                  >
                    <Td className="font-mono font-semibold">
                      <Link
                        href={`/companies/${encodeURIComponent(i.symbol)}`}
                        className="text-link hover:underline"
                      >
                        {i.symbol}
                      </Link>
                      {p && (
                        <span className="ml-2 rounded bg-primary px-1.5 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
                          Owned
                        </span>
                      )}
                    </Td>
                    <Td>{i.name}</Td>
                    <Td numeric className="font-medium">
                      {i.ltp === null ? "—" : price.format(i.ltp)}
                    </Td>
                    <Td numeric className={tone(i.change)}>
                      {i.change === null || i.changePct === null ? (
                        "—"
                      ) : (
                        <>
                          <span className="block font-medium">
                            {up ? "+" : ""}
                            {price.format(i.change)}
                          </span>
                          <span className="block text-xs">
                            {up ? "+" : ""}
                            {i.changePct.toFixed(2)}%
                          </span>
                        </>
                      )}
                    </Td>
                    <Td numeric className="text-muted">
                      {i.volume === null ? "—" : whole.format(i.volume)}
                    </Td>
                    <Td numeric>
                      {p ? (
                        <Link
                          href={`/companies/${encodeURIComponent(i.symbol)}#trade`}
                          className="block hover:underline"
                        >
                          <span className="block font-medium">
                            {p.quantity.toLocaleString("en-IN")} shares
                            {p.value !== null && ` · ${money(p.value)}`}
                          </span>
                          {p.pnl !== null && p.pnlPct !== null && (
                            <span className={`block text-xs ${tone(p.pnl)}`}>
                              {signed(p.pnl)} ({p.pnlPct > 0 ? "+" : ""}
                              {p.pnlPct.toFixed(2)}%)
                            </span>
                          )}
                        </Link>
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </Td>
                    <Td className="text-muted">{i.sector}</Td>
                    <Td>
                      {i.category ? (
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold ${categoryStyles[i.category] ?? ""}`}
                        >
                          {i.category}
                        </span>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td numeric>{i.listingYear ?? "—"}</Td>
                    <Td numeric>{show(i.faceValue)}</Td>
                    <Td numeric>{show(i.sharesOutstandingMn)}</Td>
                    <Td numeric className={(i.eps ?? 0) < 0 ? "text-danger" : ""}>
                      {show(i.eps)}
                    </Td>
                    <Td numeric>{show(i.navPerShare)}</Td>
                    <Td numeric>{show(i.lastDividendPct)}</Td>
                    <Td>{i.marginable === null ? "—" : i.marginable ? "Yes" : "No"}</Td>
                    <Td className="text-muted">
                      {i.addedAt ? shortDate.format(new Date(i.addedAt)) : "—"}
                    </Td>
                    <Td numeric>
                      <button
                        type="button"
                        disabled={removing === i.symbol}
                        onClick={() => remove(i.symbol)}
                        aria-label={`Remove ${i.symbol} from watchlist`}
                        className="rounded-md border border-border-strong px-2.5 py-1 text-xs font-medium text-danger transition hover:bg-danger-bg disabled:opacity-50"
                      >
                        {removing === i.symbol ? "Removing…" : "Remove"}
                      </button>
                    </Td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={17} className="px-4 py-10 text-center text-muted">
                    {items.length === 0 ? (
                      <>
                        Your watchlist is empty. Open any company from the{" "}
                        <Link href="/companies" className="text-link hover:underline">
                          companies list
                        </Link>{" "}
                        and click &ldquo;Add to Watchlist&rdquo;.
                      </>
                    ) : (
                      "No stocks in your watchlist match these filters."
                    )}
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

function Stat({
  label,
  value,
  className = "",
}: {
  label: string;
  value: number;
  className?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 text-xl font-semibold tabular-nums ${className}`}>{value}</dd>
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
