"use client";
import { useEffect, useId, useRef, useState } from "react";
import { bdt, type WalletTransaction } from "@/lib/wallet-api";
import { useLedgerHistory } from "./use-wallet-data";
import { WalletAccessBoundary } from "./wallet-access-boundary";
import { cashHistory, type HistoryRange } from "./wallet-history-data";
import {
  axisCurrency,
  ledgerGeometry,
  ledgerTimestamp,
} from "./wallet-chart-presentation";
function EventDetails({ row }: { row: WalletTransaction }) {
  return (
    <dl className="ledger-event-details">
      <div>
        <dt>Timestamp (UTC)</dt>
        <dd>
          <time dateTime={row.createdAt}>{ledgerTimestamp(row.createdAt)}</time>
        </dd>
      </div>
      <div>
        <dt>Ledger balance after</dt>
        <dd>{bdt(row.balanceAfter)}</dd>
      </div>
      <div>
        <dt>Amount / type</dt>
        <dd>
          {typeof row.amount === "string" ? bdt(row.amount) : "Not provided"} ·{" "}
          {row.type?.replaceAll("_", " ") || "Not provided"}
        </dd>
      </div>
      <div>
        <dt>Reference</dt>
        <dd>{row.referenceId || "Not provided"}</dd>
      </div>
      <div>
        <dt>Ledger entry</dt>
        <dd>{row.id}</dd>
      </div>
    </dl>
  );
}
export function WalletHistoryChart({
  rows,
  loaded,
  error,
}: {
  rows: WalletTransaction[];
  loaded: boolean;
  error: string;
}) {
  const [range, setRange] = useState<HistoryRange>("1W"),
    [now, setNow] = useState(() => Date.now());
  const [pinned, setPinned] = useState<string | null>(null),
    [focused, setFocused] = useState(0);
  const pointRefs = useRef<(SVGGElement | null)[]>([]);
  const fillId = useId().replaceAll(":", "");
  const [plotWidth, setPlotWidth] = useState(800);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const update = () => setPlotWidth(media.matches ? 400 : 800);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const history = cashHistory(rows, range, now),
    points = history.points;
  const geometry = ledgerGeometry(points, plotWidth);
  const pinnedIndex = points.findIndex((row) => row.id === pinned),
    pinnedRow = points[pinnedIndex];
  function pin(index: number, cycle = false) {
    let selected = index;
    if (cycle) {
      const p = geometry.points[index];
      const neighbours = geometry.points
        .filter(
          (other) =>
            Math.abs(other.x - p.x) <= 12 && Math.abs(other.y - p.y) <= 12,
        )
        .map((other) => other.index);
      const previous = neighbours.indexOf(pinnedIndex);
      if (previous >= 0)
        selected = neighbours[(previous + 1) % neighbours.length];
    }
    setPinned(points[selected].id);
  }
  function focusPoint(index: number) {
    const next = Math.max(0, Math.min(points.length - 1, index));
    setFocused(next);
    pointRefs.current[next]?.focus();
  }
  return (
    <section
      className="account-card history-chart premium-ledger-chart rounded-2xl border border-border bg-surface p-5 sm:p-7"
      aria-label="Wallet cash balance history"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="chart-kicker">TRANSACTION-BASED HISTORY</p>
          <h2 className="chart-title">Capital, through time.</h2>
          <p className="text-sm text-muted">
            Historical ledger cash · not investment profit. All timestamps are
            UTC.
          </p>
        </div>
        <div
          role="group"
          aria-label="History period"
          className="wallet-period flex gap-1"
        >
          {(["1W", "1M", "1Y"] as const).map((r) => (
            <button
              type="button"
              key={r}
              aria-pressed={r === range}
              onClick={() => {
                setNow(Date.now());
                setRange(r);
                setPinned((current) =>
                  cashHistory(rows, r, Date.now()).points.some(
                    (row) => row.id === current,
                  )
                    ? current
                    : null,
                );
                setFocused(0);
              }}
              className={`rounded-lg px-3 py-2 text-sm ${r === range ? "bg-primary text-primary-foreground" : "text-muted"}`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p role="alert" className="mt-5 text-danger">
          History unavailable. No balance is estimated.
        </p>
      ) : !loaded ? (
        <p role="status" className="mt-5">
          Loading ledger history…
        </p>
      ) : history.invalid ? (
        <p role="alert" className="mt-5 text-danger">
          History contains invalid data. Chart unavailable.
        </p>
      ) : !points.length ? (
        <p role="status" className="py-10 text-muted">
          No ledger events in this period.
          {history.opening
            ? ` Last recorded balance before this period: ${bdt(history.opening.balanceAfter)}.`
            : ""}
        </p>
      ) : (
        <>
          <div className="ledger-chart-summary">
            <div>
              <p className="ledger-caption">CLOSING LEDGER CASH</p>
              <p className="ledger-chart-amount">
                {bdt(points.at(-1)!.balanceAfter)}
              </p>
            </div>
            <span className="ledger-scale-badge">
              {geometry.zoomed
                ? "Zoomed balance range"
                : "Adaptive balance range"}
            </span>
          </div>
          <p className="mt-5 text-xs text-muted">
            {geometry.zoomed
              ? "Balance axis does not start at zero."
              : "Adaptive balance axis."}{" "}
            Recorded range: {bdt(geometry.spread)}.
          </p>
          <p className="mt-2 text-xs text-muted">
            Select a point for transaction details. Repeated taps cycle
            overlapping points.
          </p>
          <p className="sr-only">
            Arrow keys navigate points; Enter or Space selects; Escape closes
            details. Focus alone does not select a transaction.
          </p>
          <div
            className="ledger-plot-scroll"
            tabIndex={0}
            role="region"
            aria-label="Scrollable ledger chart"
          >
            <svg
              viewBox={`0 0 ${plotWidth} 300`}
              className="ledger-chart interactive-ledger-chart"
              role="group"
              aria-label={`${range} historical ledger cash, ${points.length} individual transaction points`}
            >
              <defs>
                <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--success)"
                    stopOpacity="0.20"
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--success)"
                    stopOpacity="0.015"
                  />
                </linearGradient>
              </defs>
              {geometry.ticks.map((tick, index) => (
                <g key={index}>
                  <line
                    x1="130"
                    x2={plotWidth - 40}
                    y1={tick.y}
                    y2={tick.y}
                    className="chart-grid"
                  />
                  <text x="118" y={tick.y + 5} textAnchor="end">
                    {axisCurrency(tick.value)}
                  </text>
                </g>
              ))}
              {geometry.areaPath && (
                <path
                  d={geometry.areaPath}
                  fill={`url(#${fillId})`}
                  className="ledger-area"
                  aria-hidden="true"
                />
              )}
              {points.length > 1 && (
                <path d={geometry.path} fill="none" className="chart-line" />
              )}
              {geometry.points.map((p) => (
                <g
                  key={p.row.id}
                  ref={(el) => {
                    pointRefs.current[p.index] = el;
                  }}
                  role="button"
                  tabIndex={
                    p.index === Math.min(focused, points.length - 1) ? 0 : -1
                  }
                  aria-label={`Transaction ${p.index + 1}, ${ledgerTimestamp(p.row.createdAt)}, ledger ${bdt(p.row.balanceAfter)}`}
                  aria-pressed={pinned === p.row.id}
                  className="ledger-point"
                  onFocus={() => {
                    setFocused(p.index);
                  }}
                  onClick={() => pin(p.index, true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      pin(p.index);
                    } else if (
                      [
                        "ArrowRight",
                        "ArrowDown",
                        "ArrowLeft",
                        "ArrowUp",
                        "Home",
                        "End",
                      ].includes(e.key)
                    ) {
                      e.preventDefault();
                      focusPoint(
                        e.key === "Home"
                          ? 0
                          : e.key === "End"
                            ? points.length - 1
                            : p.index +
                              (["ArrowRight", "ArrowDown"].includes(e.key)
                                ? 1
                                : -1),
                      );
                    } else if (e.key === "Escape") {
                      setPinned(null);
                    }
                  }}
                >
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="28"
                    fill="transparent"
                    className="ledger-point-hit"
                  />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={pinned === p.row.id ? 7 : 5}
                    className="chart-dot"
                    pointerEvents="none"
                  />
                </g>
              ))}
              {geometry.xTicks.map((tick, i) => (
                <text key={i} x={tick.x} y="270" textAnchor={tick.anchor}>
                  {tick.label}
                </text>
              ))}
            </svg>
          </div>
          <p className="text-sm text-muted">
            {points.length} recorded events · Closing ledger{" "}
            {bdt(points.at(-1)!.balanceAfter)}
            {history.opening
              ? ` · Opening record ${bdt(history.opening.balanceAfter)}`
              : " · Opening balance before this period unavailable"}
          </p>
          {pinnedRow && (
            <section
              aria-label="Selected ledger transaction"
              aria-live="polite"
              onKeyDown={(e) => {
                if (e.key === "Escape") setPinned(null);
              }}
              className="ledger-pinned"
            >
              <h3 className="font-semibold">
                Transaction {pinnedIndex + 1} of {points.length}
              </h3>
              <EventDetails row={pinnedRow} />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pinnedIndex === 0}
                  onClick={() => pin(pinnedIndex - 1)}
                  className="rounded-lg border border-border-strong px-3 py-2 text-sm"
                >
                  Previous point
                </button>
                <button
                  type="button"
                  disabled={pinnedIndex === points.length - 1}
                  onClick={() => pin(pinnedIndex + 1)}
                  className="rounded-lg border border-border-strong px-3 py-2 text-sm"
                >
                  Next point
                </button>
                <button
                  type="button"
                  onClick={() => setPinned(null)}
                  className="rounded-lg border border-border-strong px-3 py-2 text-sm"
                >
                  Close details
                </button>
              </div>
            </section>
          )}
          <details className="ledger-event-list mt-4">
            <summary className="cursor-pointer text-sm text-link">
              Browse all recorded transactions — exact timestamps and balances
            </summary>
            <ol
              className="chart-values mt-3 space-y-2"
              aria-label="Recorded transaction summaries"
            >
              {points.map((row, index) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className="ledger-event-button"
                    aria-label={`Select transaction ${index + 1}, ${ledgerTimestamp(row.createdAt)}, ${bdt(row.balanceAfter)}`}
                    aria-pressed={pinned === row.id}
                    onClick={() => pin(index)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setPinned(null);
                    }}
                  >
                    {index + 1}. {ledgerTimestamp(row.createdAt)} ·{" "}
                    {bdt(row.balanceAfter)}
                  </button>
                </li>
              ))}
            </ol>
          </details>
        </>
      )}
      <p className="mt-4 border-t border-border pt-4 text-xs text-muted">
        Latest 500 recorded events. Ranges: 7, 30 or 365 days. A minimum BDT 1
        scale keeps small movements in context; details show exact cents and
        microseconds. Straight segments and shading connect recorded events,
        without inventing intermediate transactions or investment returns.
      </p>
    </section>
  );
}
function AuthorizedOverviewCashHistory() {
  const { rows, loaded, error } = useLedgerHistory();
  return <WalletHistoryChart rows={rows} loaded={loaded} error={error} />;
}

export function OverviewCashHistory() {
  return (
    <WalletAccessBoundary compact>
      <AuthorizedOverviewCashHistory />
    </WalletAccessBoundary>
  );
}
