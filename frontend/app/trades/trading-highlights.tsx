"use client";

// Feature 6 · Owner: Nehal · Recent trades and realized P/L on the profile overview.
import Link from "next/link";
import { useEffect, useState } from "react";
import { money, tradeApi, type Trade } from "@/lib/trade-api";
import { card } from "../profile/profile-shell";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

export function TradingHighlights() {
  const [trades, setTrades] = useState<Trade[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    tradeApi.getTrades().then(setTrades, () => setFailed(true));
  }, []);

  const realized = (trades ?? []).reduce((s, t) => s + Number(t.realizedPnl ?? 0), 0);
  const closed = (trades ?? []).filter((t) => t.realizedPnl !== null);
  const best = closed.reduce<Trade | null>(
    (b, t) => (b === null || Number(t.realizedPnl) > Number(b.realizedPnl) ? t : b),
    null,
  );

  return (
    <section className={card}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Trading highlights</h2>
        <Link href="/trades" className="text-sm text-link hover:underline">
          All trades →
        </Link>
      </div>
      {failed ? (
        <p className="mt-3 text-sm text-muted">
          Trades are unavailable right now. If you use an authenticator, verify it on the{" "}
          <Link href="/wallet" className="text-link hover:underline">
            wallet page
          </Link>
          .
        </p>
      ) : !trades ? (
        <p className="mt-3 text-sm text-muted">Loading…</p>
      ) : trades.length === 0 ? (
        <p className="mt-3 text-sm text-muted">
          No trades yet. Open any company from the{" "}
          <Link href="/companies" className="text-link hover:underline">
            directory
          </Link>{" "}
          to buy your first shares.
        </p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted">Trades</dt>
              <dd className="text-lg font-semibold tabular-nums">{trades.length}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Realized P/L</dt>
              <dd
                className={`text-lg font-semibold tabular-nums ${realized > 0 ? "text-success" : realized < 0 ? "text-danger" : ""}`}
              >
                {realized > 0 ? "+" : ""}
                {money(realized)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Best sale</dt>
              <dd className="text-lg font-semibold tabular-nums">
                {best ? `${best.symbol} ${Number(best.realizedPnl) > 0 ? "+" : ""}${money(best.realizedPnl!)}` : "—"}
              </dd>
            </div>
          </dl>
          <ul className="mt-4 divide-y divide-border text-sm">
            {trades.slice(0, 5).map((t) => (
              <li key={t.id} className="flex flex-wrap justify-between gap-2 py-2 tabular-nums">
                <span>
                  <span className={t.side === "buy" ? "font-medium text-success" : "font-medium text-danger"}>
                    {t.side === "buy" ? "Bought" : "Sold"}
                  </span>{" "}
                  {Number(t.quantity).toLocaleString("en-IN")}{" "}
                  <Link href={`/companies/${t.symbol}`} className="font-mono text-link hover:underline">
                    {t.symbol}
                  </Link>{" "}
                  @ {money(t.price)}
                </span>
                <span className="text-muted">{date.format(new Date(t.createdAt))}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
