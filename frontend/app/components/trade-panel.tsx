"use client";

// Feature 6: Virtual Buy and Sell Trading · Owner: Nehal
// Buy/sell box on each company page, with this company's recent trades.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  estimate,
  money,
  newOrderKey,
  tradeApi,
  type Side,
  type Trade,
  type TradeQuote,
} from "@/lib/trade-api";

type Review = { side: Side; quantity: number; key: string };

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const whole = (v: string | number) => Number(v).toLocaleString("en-IN");

export function TradePanel({ symbol }: { symbol: string }) {
  const [quote, setQuote] = useState<TradeQuote | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loadError, setLoadError] = useState<{ message: string; mfa: boolean } | null>(null);
  const [side, setSide] = useState<Side>("buy");
  const [quantity, setQuantity] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [q, t] = await Promise.all([tradeApi.getQuote(symbol), tradeApi.getTrades(symbol)]);
      setQuote(q);
      setTrades(t);
      setLoadError(null);
    } catch (e) {
      const mfa = e instanceof ApiError && e.message.startsWith("WALLET_MFA_REQUIRED");
      setLoadError({ message: e instanceof Error ? e.message : "Trading is unavailable", mfa });
    }
  }, [symbol]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data from the API on mount
    void load();
  }, [load]);

  if (loadError) {
    return (
      <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Trade {symbol}</h2>
        {loadError.mfa ? (
          <p className="mt-2 text-sm text-muted">
            Trading uses your wallet, which is protected by your authenticator.{" "}
            <Link href="/wallet" className="text-link hover:underline">
              Verify on the wallet page
            </Link>{" "}
            and come back.
          </p>
        ) : (
          <p className="mt-2 text-sm text-danger">{loadError.message}</p>
        )}
      </section>
    );
  }
  if (!quote) {
    return (
      <section className="rounded-xl border border-border bg-surface p-5 text-sm text-muted sm:p-6">
        Loading trading…
      </section>
    );
  }

  const rate = quote.commissionRate;
  const qty = Number(quantity);
  const validQty = Number.isInteger(qty) && qty >= 1;
  const est = validQty ? estimate(quote.price, qty, rate, side) : null;
  const owned = Number(quote.holding?.quantity ?? 0);
  const saleable = Number(quote.holding?.saleableQuantity ?? 0);
  const avgCost = quote.holding ? Number(quote.holding.averageCost) : null;
  const unitCost = Number(quote.price) * (1 + Number(rate));
  const maxQty = side === "buy" ? Math.max(0, Math.floor(Number(quote.availableBalance) / unitCost)) : saleable;
  const problem = !validQty
    ? null
    : side === "buy" && est!.total > Number(quote.availableBalance)
      ? "Not enough available cash for this order."
      : side === "sell" && qty > saleable
        ? `You can sell at most ${whole(saleable)} shares.`
        : null;
  const pnl = side === "sell" && est && avgCost !== null ? est.total - avgCost * qty : null;

  async function place(order: Review) {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const body = { symbol, quantity: order.quantity, idempotencyKey: order.key };
      const result = order.side === "buy" ? await tradeApi.buy(body) : await tradeApi.sell(body);
      setMessage(
        `${result.side === "buy" ? "Bought" : "Sold"} ${whole(result.quantity)} ${result.symbol} at ${money(result.price)} ` +
          `(${result.side === "buy" ? "cost" : "proceeds"} ${money(result.total)} incl. ${money(result.fee)} commission). ` +
          `Cash balance: ${money(result.balanceAfter)}.`,
      );
      setReview(null);
      setUncertain(false);
      setQuantity("");
      await load();
    } catch (e) {
      // 503 = the outcome is unknown; keep the same key so a retry can't trade twice.
      const unknown = e instanceof ApiError && (e.status === 503 || e.status === 0);
      setUncertain(unknown);
      if (!unknown) setReview(null);
      setError(e instanceof Error ? e.message : "The order failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className="rounded-xl border border-border bg-surface p-5 sm:p-6"
      aria-busy={pending}
      aria-labelledby="trade-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="trade-heading" className="text-lg font-semibold">
          Trade {symbol}
        </h2>
        <div role="group" aria-label="Order side" className="inline-flex rounded-lg border border-border-strong p-0.5">
          {(["buy", "sell"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              disabled={pending || !!review}
              onClick={() => {
                setSide(s);
                setError(null);
              }}
              className={`rounded-md px-4 py-1 text-sm transition disabled:opacity-60 ${
                side === s ? "bg-surface-muted font-medium text-foreground" : "text-muted hover:text-foreground"
              }`}
            >
              {s === "buy" ? "Buy" : "Sell"}
            </button>
          ))}
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Info label="Market price" value={money(quote.price)} hint={`Close ${date.format(new Date(quote.sessionDate))}`} />
        <Info label="Available cash" value={money(quote.availableBalance)} />
        <Info label="You own" value={`${whole(owned)} shares`} hint={owned ? `${whole(saleable)} saleable` : undefined} />
        <Info label="Average cost" value={avgCost === null ? "—" : money(avgCost)} hint="per share, incl. fees" />
      </dl>

      {message && (
        <p role="status" className="mt-4 rounded-lg border border-success-border bg-success-bg px-3 py-2 text-sm text-success">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}

      {!review ? (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (validQty && !problem) setReview({ side, quantity: qty, key: newOrderKey() });
          }}
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="block flex-1 text-sm">
              <span className="font-medium">Quantity (shares)</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  setMessage(null);
                }}
                className="mt-1.5 block w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                placeholder="e.g. 100"
              />
            </label>
            <button
              type="button"
              disabled={maxQty < 1}
              onClick={() => setQuantity(String(maxQty))}
              className="rounded-lg border border-border-strong px-3 py-2 text-sm hover:bg-surface-muted disabled:opacity-50"
            >
              Max {maxQty > 0 ? whole(maxQty) : ""}
            </button>
          </div>

          {est && (
            <dl className="space-y-1 rounded-lg bg-surface-muted p-3 text-sm tabular-nums">
              <Row label={`${whole(qty)} × ${money(quote.price)}`} value={money(est.value)} />
              <Row label={`Commission (${(Number(rate) * 100).toFixed(1)}%)`} value={`${side === "buy" ? "+" : "−"} ${money(est.fee)}`} />
              <Row label={side === "buy" ? "Estimated cost" : "Estimated proceeds"} value={money(est.total)} strong />
              {pnl !== null && (
                <Row
                  label="Estimated profit / loss"
                  value={`${pnl >= 0 ? "+" : ""}${money(pnl)}`}
                  tone={pnl > 0 ? "text-success" : pnl < 0 ? "text-danger" : undefined}
                />
              )}
            </dl>
          )}
          {problem && <p className="text-sm text-danger">{problem}</p>}
          {side === "sell" && owned === 0 && <p className="text-sm text-muted">You don&apos;t own any {symbol} shares yet.</p>}

          <button
            type="submit"
            disabled={!validQty || !!problem || pending}
            className="w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            Review {side === "buy" ? "buy" : "sell"} order
          </button>
        </form>
      ) : (
        <div className="mt-4 space-y-3 rounded-lg border border-border-strong p-4">
          <p className="text-sm">
            {review.side === "buy" ? "Buy" : "Sell"} <strong>{whole(review.quantity)}</strong> {symbol} shares at the latest
            price of <strong>{money(quote.price)}</strong>. Estimated{" "}
            {review.side === "buy" ? "cost" : "proceeds"}{" "}
            <strong>{money(estimate(quote.price, review.quantity, rate, review.side).total)}</strong> including commission.
          </p>
          <p className="text-xs text-muted">Virtual money only. The final price is the latest price when the order runs.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => void place(review)}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
            >
              {pending ? "Placing order…" : uncertain ? "Retry the same order" : `Confirm ${review.side}`}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setReview(null);
                setUncertain(false);
                setError(null);
              }}
              className="rounded-lg border border-border-strong px-4 py-2 text-sm hover:bg-surface-muted disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mt-6 border-t border-border pt-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Your {symbol} trades</h3>
          <Link href="/trades" className="text-sm text-link hover:underline">
            All trades →
          </Link>
        </div>
        {trades.length === 0 ? (
          <p className="mt-2 text-sm text-muted">No trades in {symbol} yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border text-sm">
            {trades.slice(0, 5).map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 tabular-nums">
                <span>
                  <span className={t.side === "buy" ? "font-medium text-success" : "font-medium text-danger"}>
                    {t.side === "buy" ? "Bought" : "Sold"}
                  </span>{" "}
                  {whole(t.quantity)} @ {money(t.price)}
                </span>
                <span className="text-muted">{dateTime.format(new Date(t.createdAt))}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Info({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={`${strong ? "font-semibold" : ""} ${tone ?? ""}`}>{value}</dd>
    </div>
  );
}
