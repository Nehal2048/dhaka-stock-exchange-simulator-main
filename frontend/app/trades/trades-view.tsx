"use client";

// Feature 6: Virtual Buy and Sell Trading · Owner: Nehal
// Holdings and full trade history for the logged-in user.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiError } from "@/lib/api";
import { money, tradeApi, type Holding, type Trade } from "@/lib/trade-api";
import { ProfileShell, card } from "../profile/profile-shell";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const whole = (v: string | number) => Number(v).toLocaleString("en-IN");
const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
const tone = (v: number) => (v > 0 ? "text-success" : v < 0 ? "text-danger" : "");

export function TradesView() {
  return (
    <ProfileShell title="Trades" description="Your shares, and every buy and sell you've made.">
      {() => <TradesContent />}
    </ProfileShell>
  );
}

function TradesContent() {
  const [holdings, setHoldings] = useState<Holding[] | null>(null);
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [error, setError] = useState<{ message: string; mfa: boolean } | null>(null);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    Promise.all([tradeApi.getHoldings(), tradeApi.getTrades()])
      .then(([h, t]) => {
        setHoldings(h);
        setTrades(t);
      })
      .catch((e: unknown) =>
        setError({
          message: e instanceof Error ? e.message : "Trades are unavailable",
          mfa: e instanceof ApiError && e.message.startsWith("WALLET_MFA_REQUIRED"),
        }),
      );
  }, []);

  const shown = useMemo(() => {
    const q = filter.trim().toUpperCase();
    return (trades ?? []).filter((t) => !q || t.symbol.includes(q));
  }, [trades, filter]);

  if (error) {
    return (
      <section className={card}>
        {error.mfa ? (
          <p className="text-sm text-muted">
            Your trades are protected by your authenticator.{" "}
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
  }
  if (!holdings || !trades) return <p className="text-sm text-muted">Loading your trades…</p>;

  const rows = holdings.map((h) => {
    const cost = Number(h.quantity) * Number(h.averageCost);
    const value = h.lastPrice === null ? null : Number(h.quantity) * Number(h.lastPrice);
    return { ...h, cost, value, pnl: value === null ? null : value - cost };
  });
  const totalCost = rows.reduce((s, r) => s + r.cost, 0);
  const totalValue = rows.reduce((s, r) => s + (r.value ?? r.cost), 0);
  const unrealized = totalValue - totalCost;
  const realized = trades.reduce((s, t) => s + Number(t.realizedPnl ?? 0), 0);
  const fees = trades.reduce((s, t) => s + Number(t.fee), 0);

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Holdings value" value={money(totalValue)} />
        <Stat label="Unrealized P/L" value={signed(unrealized)} className={tone(unrealized)} />
        <Stat label="Realized P/L" value={signed(realized)} className={tone(realized)} />
        <Stat label="Commission paid" value={money(fees)} />
      </dl>

      <section className={card}>
        <h2 className="mb-4 text-lg font-semibold">Holdings</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">
            You don&apos;t own any shares yet.{" "}
            <Link href="/companies" className="text-link hover:underline">
              Pick a company
            </Link>{" "}
            and use the Trade box on its page.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <Th>Symbol</Th>
                  <Th numeric>Quantity</Th>
                  <Th numeric>Saleable</Th>
                  <Th numeric>Avg. cost</Th>
                  <Th numeric>Last price</Th>
                  <Th numeric>Market value</Th>
                  <Th numeric>Unrealized P/L</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.symbol}>
                    <Td>
                      <Link href={`/companies/${r.symbol}#trade`} className="font-mono font-semibold text-link hover:underline">
                        {r.symbol}
                      </Link>
                      {r.name && <span className="block text-xs text-muted">{r.name}</span>}
                    </Td>
                    <Td numeric>{whole(r.quantity)}</Td>
                    <Td numeric>{whole(r.saleableQuantity)}</Td>
                    <Td numeric>{money(r.averageCost)}</Td>
                    <Td numeric>{r.lastPrice === null ? "—" : money(r.lastPrice)}</Td>
                    <Td numeric>{r.value === null ? "—" : money(r.value)}</Td>
                    <Td numeric className={r.pnl === null ? "" : tone(r.pnl)}>
                      {r.pnl === null ? "—" : `${signed(r.pnl)} (${((r.pnl / r.cost) * 100).toFixed(2)}%)`}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={card}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Trade history</h2>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by symbol"
            aria-label="Filter trades by symbol"
            className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 sm:max-w-xs"
          />
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-muted">{trades.length === 0 ? "No trades yet." : "No trades match that symbol."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-surface-muted text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  <Th>Date</Th>
                  <Th>Symbol</Th>
                  <Th>Side</Th>
                  <Th numeric>Quantity</Th>
                  <Th numeric>Price</Th>
                  <Th numeric>Commission</Th>
                  <Th numeric>Total</Th>
                  <Th numeric>Realized P/L</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {shown.map((t) => {
                  const pnl = t.realizedPnl === null ? null : Number(t.realizedPnl);
                  return (
                    <tr key={t.id}>
                      <Td className="text-muted">{dateTime.format(new Date(t.createdAt))}</Td>
                      <Td>
                        <Link href={`/companies/${t.symbol}`} className="font-mono font-semibold text-link hover:underline">
                          {t.symbol}
                        </Link>
                      </Td>
                      <Td className={t.side === "buy" ? "font-medium text-success" : "font-medium text-danger"}>
                        {t.side === "buy" ? "Buy" : "Sell"}
                      </Td>
                      <Td numeric>{whole(t.quantity)}</Td>
                      <Td numeric>{money(t.price)}</Td>
                      <Td numeric>{money(t.fee)}</Td>
                      <Td numeric>{`${t.side === "buy" ? "−" : "+"}${money(t.total)}`}</Td>
                      <Td numeric className={pnl === null ? "text-muted" : tone(pnl)}>
                        {pnl === null ? "—" : signed(pnl)}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Stat({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-1 text-lg font-semibold tabular-nums ${className}`}>{value}</dd>
    </div>
  );
}

function Th({ children, numeric }: { children: React.ReactNode; numeric?: boolean }) {
  return <th className={`px-3 py-2.5 font-medium ${numeric ? "text-right" : ""}`}>{children}</th>;
}

function Td({ children, numeric, className = "" }: { children: React.ReactNode; numeric?: boolean; className?: string }) {
  return (
    <td className={`whitespace-nowrap px-3 py-2.5 ${numeric ? "text-right tabular-nums" : ""} ${className}`}>{children}</td>
  );
}
