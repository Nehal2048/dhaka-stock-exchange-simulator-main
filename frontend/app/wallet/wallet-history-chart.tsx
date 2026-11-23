"use client";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { bdt, type WalletTransaction } from "@/lib/wallet-api";
import { useLedgerHistory } from "./use-wallet-data";
import { WalletAccessBoundary } from "./wallet-access-boundary";
import { cashHistory, type HistoryRange } from "./wallet-history-data";
import {
  axisCurrency,
  ledgerGeometry,
  ledgerTimestamp,
} from "./wallet-chart-presentation";
import { getThemeChoice, setThemeChoice, subscribeToTheme } from "@/lib/theme";
import "./wallet-history-chart.css";

function WalletThemeSelector() {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getThemeChoice,
    () => "system",
  );
  return (
    <div className="cash-chart-period" role="group" aria-label="Wallet theme">
      {(["light", "dark", "system"] as const).map((choice) => (
        <button
          key={choice}
          type="button"
          className="cash-range-button"
          aria-pressed={theme === choice}
          onClick={() => setThemeChoice(choice)}
        >
          {choice === "light" ? (
            <>
              <span aria-hidden="true">☀ </span>Light
            </>
          ) : choice === "dark" ? (
            <>
              <span aria-hidden="true">☾ </span>Dark
            </>
          ) : (
            "System"
          )}
        </button>
      ))}
    </div>
  );
}

function eventName(type: string) {
  switch (type) {
    case "initial_capital":
      return "Initial capital";
    case "deposit":
      return "Deposit";
    case "withdrawal":
      return "Withdrawal";
    case "buy":
      return "Trade buy settlement";
    case "sell":
      return "Trade sell settlement";
    default:
      return type.replaceAll("_", " ");
  }
}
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
  const plotRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const update = () =>
      setPlotWidth(
        Math.max(220, Math.floor(plot.getBoundingClientRect().width)),
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [loaded, rows, range]);
  const history = cashHistory(rows, range, now);
  const [view, setView] = useState<"balance" | "movements">("balance");
  const [includeCapital, setIncludeCapital] = useState(false);
  const movements = view === "movements";
  const hasCapital = history.points.some(
    (row) => row.type === "initial_capital",
  );
  const hasOtherEvents = history.points.some(
    (row) => row.type !== "initial_capital",
  );
  const omitCapital =
    movements && hasCapital && hasOtherEvents && !includeCapital;
  const points = omitCapital
    ? history.points.filter((row) => row.type !== "initial_capital")
    : history.points;
  const geometry = ledgerGeometry(points, plotWidth, movements);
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
      className="history-chart premium-ledger-chart"
      aria-label="Wallet cash balance history"
    >
      <div className="cash-chart-header">
        <div>
          <h2 className="chart-title">Capital, through time.</h2>
          <p className="text-sm text-muted">Historical ledger cash</p>
        </div>
        <WalletThemeSelector />
      </div>
      <div className="cash-toolbar">
        <div role="group" aria-label="Chart view" className="cash-chart-period">
          <button
            type="button"
            className="cash-range-button"
            aria-pressed={!movements}
            onClick={() => setView("balance")}
          >
            Balance history
          </button>
          <button
            type="button"
            className="cash-range-button"
            aria-pressed={movements}
            onClick={() => setView("movements")}
          >
            Cash movements
          </button>
        </div>
        <div
          role="group"
          aria-label="History period"
          className="wallet-period cash-chart-period"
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
              className="cash-range-button"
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
          <div className="ledger-chart-summary cash-chart-summary">
            <div>
              <p className="ledger-caption">
                CLOSING BALANCE <span>· BDT</span>
              </p>
              <p className="ledger-chart-amount">
                {bdt(history.points.at(-1)!.balanceAfter)}
              </p>
            </div>
            <span className="cash-event-count">
              {points.length} recorded{" "}
              {points.length === 1 ? "event" : "events"}
            </span>
            {movements && hasCapital && hasOtherEvents && (
              <label className="cash-event-count flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeCapital}
                  onChange={(event) => {
                    setIncludeCapital(event.target.checked);
                    setFocused(0);
                  }}
                />
                Include initial capital
              </label>
            )}
          </div>
          <p className="sr-only">
            Arrow keys navigate points; Enter or Space selects; Escape closes
            details. Focus alone does not select a transaction.
          </p>
          <div className="cash-chart-workspace">
            <div
              ref={plotRef}
              className="ledger-plot-scroll cash-chart-plot"
              tabIndex={0}
              role="region"
              aria-label="Scrollable ledger chart"
            >
              <svg
                viewBox={`0 0 ${plotWidth} 260`}
                className="ledger-chart interactive-ledger-chart"
                role="group"
                aria-label={`${range} ${movements ? "cash movements" : "historical ledger cash"}, ${points.length} individual transaction points`}
              >
                <defs>
                  <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="var(--cash-accent)"
                      stopOpacity="0.22"
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--cash-accent)"
                      stopOpacity="0.01"
                    />
                  </linearGradient>
                </defs>
                {geometry.ticks.map((tick, index) => (
                  <g key={index}>
                    <line
                      x1={geometry.plotLeft}
                      x2={geometry.plotRight}
                      y1={tick.y}
                      y2={tick.y}
                      className="chart-grid"
                    />
                    <text
                      x={geometry.plotLeft - 14}
                      y={tick.y + 4}
                      textAnchor="end"
                      aria-label={axisCurrency(tick.value)}
                    >
                      {axisCurrency(tick.value).replace("BDT ", "")}
                    </text>
                  </g>
                ))}
                {!movements && geometry.areaPath && (
                  <path
                    d={geometry.areaPath}
                    fill={`url(#${fillId})`}
                    className="ledger-area"
                    aria-hidden="true"
                  />
                )}
                {!movements && points.length > 1 && (
                  <path d={geometry.path} fill="none" className="chart-line" />
                )}
                {pinnedRow && (
                  <g aria-hidden="true" className="cash-selection-guide">
                    <line
                      x1={geometry.points[pinnedIndex].x}
                      x2={geometry.points[pinnedIndex].x}
                      y1={geometry.plotTop}
                      y2={geometry.plotBottom}
                    />
                    <circle
                      cx={geometry.points[pinnedIndex].x}
                      cy={geometry.points[pinnedIndex].y}
                      r="11"
                    />
                  </g>
                )}
                {movements && (
                  <g aria-hidden="true" className="cash-movement-bars">
                    <line
                      x1={geometry.plotLeft}
                      x2={geometry.plotRight}
                      y1={geometry.zeroY}
                      y2={geometry.zeroY}
                      className="cash-zero-line"
                    />
                    {geometry.points.map(
                      (p) =>
                        p.movement !== null && (
                          <rect
                            key={p.row.id}
                            x={p.x - 4}
                            width="8"
                            rx="2"
                            y={Math.min(p.y, geometry.zeroY)}
                            height={Math.abs(p.y - geometry.zeroY)}
                            className={
                              p.movement < BigInt(0)
                                ? "cash-outflow"
                                : "cash-inflow"
                            }
                          />
                        ),
                    )}
                  </g>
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
                    aria-label={`Transaction ${p.index + 1}, ${ledgerTimestamp(p.row.createdAt)}, ${eventName(p.row.type)}, ${movements ? (p.movement === null ? "amount unavailable" : bdt(p.row.amount)) : bdt(p.row.balanceAfter)}`}
                    aria-pressed={pinned === p.row.id}
                    className={`ledger-point ${movements && p.movement !== null && p.movement < BigInt(0) ? "cash-negative-point" : ""}`}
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
                      r="22"
                      fill="transparent"
                      className="ledger-point-hit"
                    />
                    {movements && p.movement === null ? (
                      <text
                        x={p.x}
                        y={p.y + 4}
                        textAnchor="middle"
                        pointerEvents="none"
                      >
                        ×
                      </text>
                    ) : (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={pinned === p.row.id ? 5 : 3}
                        className="chart-dot"
                        pointerEvents="none"
                      />
                    )}
                  </g>
                ))}
                {geometry.xTicks.map((tick, i) => (
                  <text key={i} x={tick.x} y="247" textAnchor={tick.anchor}>
                    {tick.label}
                  </text>
                ))}
              </svg>
            </div>
            <aside
              className="cash-chart-activity"
              aria-label="Recent events in this period"
            >
              <h3>Recent events</h3>
              {points
                .slice(-3)
                .reverse()
                .map((row, index) => (
                  <button
                    key={row.id}
                    type="button"
                    aria-pressed={row.id === pinned}
                    onClick={() => pin(points.length - 1 - index)}
                  >
                    <span>
                      {eventName(row.type)}
                      <small>
                        {ledgerTimestamp(row.createdAt).slice(0, 16)} UTC
                      </small>
                    </span>
                    <strong>
                      {typeof row.amount === "string" ? bdt(row.amount) : "—"}
                    </strong>
                  </button>
                ))}
            </aside>
          </div>
          {pinnedRow && (
            <section
              aria-label="Selected ledger transaction"
              aria-live="polite"
              onKeyDown={(e) => {
                if (e.key === "Escape") setPinned(null);
              }}
              className="ledger-pinned cash-chart-details"
            >
              <div className="cash-detail-heading">
                <div>
                  <p className="ledger-caption">RECORDED TRANSACTION</p>
                  <h3>
                    Transaction {pinnedIndex + 1} of {points.length}{" "}
                    <span>· {eventName(pinnedRow.type)}</span>
                  </h3>
                </div>
                <strong>{bdt(pinnedRow.balanceAfter)}</strong>
              </div>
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
      <p className="cash-chart-disclosure">
        BDT · UTC · Latest 500 wallet records.
        {points.length > 0 &&
          (movements
            ? " Bars show signed cash amounts. Events at the same time may overlap." +
              (omitCapital
                ? " Initial capital is excluded from this view."
                : "") +
              (geometry.points.some((point) => point.movement === null)
                ? " × marks an unavailable amount."
                : "")
            : ` Steps show recorded balances between events.${geometry.zoomed ? " Balance axis starts above zero." : ""}`)}{" "}
        1W / 1M / 1Y cover 7 / 30 / 365 days.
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
