"use client";

// Feature 10: Portfolio Profit and Loss Analysis · Owner: Nehal · Sprint 3
// P/L over time (UML PnlPoint). One line for the whole portfolio or one company, or one
// line per company (up to 4) to compare them. The metric picks what each line shows:
// P/L in BDT, gain % against the buying price, total return %, or market value.
// Hover (or touch) shows that day's figures; a table view is below the chart.
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { PnlPoint } from "@/lib/portfolio-api";
import { money } from "@/lib/trade-api";

export type PnlMetric = "pnl" | "gainPct" | "returnPct" | "value";

export const METRICS: { value: PnlMetric; label: string; help: string }[] = [
  {
    value: "pnl",
    label: "P/L (BDT)",
    help: "Realized + unrealized profit or loss, in BDT",
  },
  {
    value: "gainPct",
    label: "Gain % vs cost",
    help: "Value of the shares held against what you paid for them (incl. commission)",
  },
  {
    value: "returnPct",
    label: "Total return %",
    help: "Realized + unrealized P/L as a % of everything you had bought by that day",
  },
  {
    value: "value",
    label: "Market value",
    help: "What the shares you held were worth at that day's closing prices",
  },
];

export interface PnlLine {
  key: string; // company code, or "all"
  label: string;
  points: PnlPoint[];
}

const HEIGHT = 280;
const PAD = { top: 16, bottom: 28, left: 72 };
// Line colours for comparing companies: the first four slots of a fixed categorical
// order, checked for colour-blind separation on this app's light and dark surfaces.
// light-dark() follows the app's theme (globals.css sets color-scheme per theme).
// Lines are also named at their ends and in the legend, never by colour alone.
const SERIES = [
  "light-dark(#257de0, #338ced)", // blue
  "light-dark(#f47230, #e76624)", // orange
  "light-dark(#00b894, #00a888)", // aqua
  "light-dark(#f2a600, #d28e05)", // yellow
];

// The value a line shows on one day; null leaves a gap (e.g. nothing held that day).
function valueOf(p: PnlPoint, metric: PnlMetric): number | null {
  switch (metric) {
    case "pnl":
      return p.realizedPnl + p.unrealizedPnl;
    case "gainPct":
      return p.totalCost > 0 ? (p.unrealizedPnl / p.totalCost) * 100 : null;
    case "returnPct":
      return p.invested > 0
        ? ((p.realizedPnl + p.unrealizedPnl) / p.invested) * 100
        : null;
    case "value":
      return p.marketValue;
  }
}

const isPct = (m: PnlMetric) => m === "gainPct" || m === "returnPct";
const signedMoney = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
const pct = (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
const shortDate = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
const compact = (v: number) =>
  new Intl.NumberFormat("en-IN", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(v);

function format(v: number | null, metric: PnlMetric) {
  if (v === null) return "—";
  if (isPct(metric)) return pct(v);
  return metric === "pnl" ? signedMoney(v) : money(v);
}

export function PnlChart({
  lines,
  metric,
}: {
  lines: PnlLine[];
  metric: PnlMetric;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const multi = lines.length > 1;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(280, Math.round(entry.contentRect.width))),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Every line on the same days, so they can be compared day by day.
  const dates = useMemo(
    () =>
      [...new Set(lines.flatMap((l) => l.points.map((p) => p.date)))].sort(),
    [lines],
  );
  const rows = useMemo(
    () =>
      lines.map((l) => {
        const byDate = new Map(l.points.map((p) => [p.date, p]));
        return dates.map((d) => {
          const p = byDate.get(d);
          return p ? { point: p, value: valueOf(p, metric) } : null;
        });
      }),
    [lines, dates, metric],
  );

  const right = multi ? 84 : 16; // room for each line's name at its end
  const chart = useMemo(() => {
    const values = rows
      .flat()
      .map((r) => r?.value)
      .filter((v): v is number => v !== null && v !== undefined);
    if (!values.length) return null;
    // Fit the axis to the data; include 0 only when the data crosses or nears it, so
    // a single company's line isn't squashed into a thin band.
    let min = Math.min(...values);
    let max = Math.max(...values);
    const span = max - min || Math.abs(max) * 0.1 || 1;
    if (metric !== "value" && min > 0 && min < span) min = 0;
    if (metric !== "value" && max < 0 && -max < span) max = 0;
    min -= span * 0.1;
    max += span * 0.1;
    const plotW = width - PAD.left - right;
    const plotH = HEIGHT - PAD.top - PAD.bottom;
    const x = (i: number) =>
      dates.length === 1
        ? PAD.left + plotW / 2
        : PAD.left + (i / (dates.length - 1)) * plotW;
    const y = (v: number) => PAD.top + ((max - v) / (max - min)) * plotH;
    const ticks = Array.from(
      { length: 4 },
      (_, i) => min + ((max - min) * i) / 3,
    );
    // Gaps stay gaps: a new segment starts after a missing day.
    const paths = rows.map((row) => {
      let d = "";
      let pen = false;
      row.forEach((r, i) => {
        if (r?.value === null || r === null) {
          pen = false;
          return;
        }
        d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(r.value).toFixed(1)}`;
        pen = true;
      });
      return d;
    });
    return { x, y, ticks, paths, plotW, min, max };
  }, [rows, dates, width, right, metric]);

  const color = (i: number) => (multi ? SERIES[i] : "var(--primary)");

  return (
    <div>
      {multi && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground">
          {lines.map((l, i) => (
            <li key={l.key} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block h-0.5 w-4 rounded-full"
                style={{ background: color(i) }}
              />
              {l.label}
            </li>
          ))}
        </ul>
      )}
      <div ref={box} className="relative" style={{ minHeight: HEIGHT }}>
        {!chart ? (
          <p
            className="flex items-center justify-center text-center text-sm text-muted"
            style={{ height: HEIGHT }}
          >
            {metric === "gainPct"
              ? "No shares held in this range, so there's no gain % to show."
              : "No trading days in this range yet. Try a longer range."}
          </p>
        ) : (
          <Plot
            chart={chart}
            rows={rows}
            dates={dates}
            lines={lines}
            metric={metric}
            width={width}
            right={right}
            color={color}
            hover={hover}
            setHover={setHover}
          />
        )}
      </div>
      {chart && (
        <ChartTable
          lines={lines}
          rows={rows}
          dates={dates}
          metric={metric}
          multi={multi}
        />
      )}
    </div>
  );
}

type Row = { point: PnlPoint; value: number | null } | null;
type Chart = {
  x: (i: number) => number;
  y: (v: number) => number;
  ticks: number[];
  paths: string[];
  plotW: number;
  min: number;
  max: number;
};

function Plot({
  chart,
  rows,
  dates,
  lines,
  metric,
  width,
  right,
  color,
  hover,
  setHover,
}: {
  chart: Chart;
  rows: Row[][];
  dates: string[];
  lines: PnlLine[];
  metric: PnlMetric;
  width: number;
  right: number;
  color: (i: number) => string;
  hover: number | null;
  setHover: (i: number | null) => void;
}) {
  const { x, y, ticks, paths, plotW, min, max } = chart;
  const multi = lines.length > 1;
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - PAD.left;
    const i =
      dates.length === 1 ? 0 : Math.round((px / plotW) * (dates.length - 1));
    setHover(Math.min(dates.length - 1, Math.max(0, i)));
  };
  const labels =
    dates.length === 1
      ? [0]
      : [0, Math.floor((dates.length - 1) / 2), dates.length - 1];
  // Each line's last value, for the end dot and its name.
  const ends = rows.map((row) => {
    for (let i = row.length - 1; i >= 0; i--)
      if (row[i] && row[i]!.value !== null) return { i, v: row[i]!.value! };
    return null;
  });
  // Keep the end names apart when lines finish close together.
  const nameY = ends
    .map((e, k) => ({ k, y: e ? y(e.v) : -1 }))
    .filter((e) => e.y >= 0)
    .sort((a, b) => a.y - b.y)
    .reduce<Map<number, number>>((m, e, n, all) => {
      const prev = n ? m.get(all[n - 1].k)! : -Infinity;
      m.set(e.k, Math.max(e.y, prev + 13));
      return m;
    }, new Map());
  const zeroInRange = metric !== "value" && min < 0 && max > 0;
  const tick = (v: number) => (isPct(metric) ? `${v.toFixed(0)}%` : compact(v));
  const last = lines.length === 1 ? ends[0] : null;

  return (
    <>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`${METRICS.find((m) => m.value === metric)?.label} from ${shortDate(dates[0])} to ${shortDate(dates[dates.length - 1])} for ${lines.map((l) => l.label).join(", ")}`}
        className="block touch-none select-none"
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={width - right}
              y1={y(t)}
              y2={y(t)}
              stroke="var(--border)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y(t)}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={11}
              fill="var(--muted)"
            >
              {tick(t)}
            </text>
          </g>
        ))}
        {zeroInRange && (
          <line
            x1={PAD.left}
            x2={width - right}
            y1={y(0)}
            y2={y(0)}
            stroke="var(--muted)"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
        )}
        {labels.map((i, n) => (
          <text
            key={i}
            x={x(i)}
            y={HEIGHT - 8}
            textAnchor={
              labels.length === 1
                ? "middle"
                : n === 0
                  ? "start"
                  : n === 2
                    ? "end"
                    : "middle"
            }
            fontSize={11}
            fill="var(--muted)"
          >
            {shortDate(dates[i])}
          </text>
        ))}
        {paths.map((d, k) => (
          <path
            key={lines[k].key}
            d={d}
            fill="none"
            stroke={color(k)}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {ends.map(
          (e, k) =>
            e && (
              <g key={lines[k].key}>
                <circle
                  cx={x(e.i)}
                  cy={y(e.v)}
                  r={4}
                  fill={color(k)}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
                {multi && (
                  <text
                    x={x(e.i) + 8}
                    y={nameY.get(k) ?? y(e.v)}
                    dominantBaseline="middle"
                    fontSize={11}
                    fontWeight={600}
                    fill="var(--foreground)"
                  >
                    {lines[k].label}
                  </text>
                )}
              </g>
            ),
        )}
        {hover !== null && (
          <g pointerEvents="none">
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1={PAD.top}
              y2={HEIGHT - PAD.bottom}
              stroke="var(--border-strong)"
              strokeWidth={1}
            />
            {rows.map((row, k) => {
              const r = row[hover];
              return r && r.value !== null ? (
                <circle
                  key={lines[k].key}
                  cx={x(hover)}
                  cy={y(r.value)}
                  r={5}
                  fill={color(k)}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              ) : null;
            })}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 w-56 rounded-lg border border-border bg-surface p-3 text-xs shadow-lg"
          style={
            x(hover) > width / 2
              ? { right: width - x(hover) + 12 }
              : { left: x(hover) + 12 }
          }
        >
          <p className="mb-1.5 font-medium text-foreground">
            {new Date(`${dates[hover]}T00:00:00`).toLocaleDateString("en-GB", {
              weekday: "short",
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
          {multi ? (
            lines.map((l, k) => (
              <div
                key={l.key}
                className="flex items-center justify-between gap-3 py-0.5"
              >
                <span className="flex items-center gap-1.5 text-muted">
                  <span
                    aria-hidden
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: color(k) }}
                  />
                  {l.label}
                </span>
                <span className="tabular-nums font-semibold text-foreground">
                  {format(rows[k][hover]?.value ?? null, metric)}
                </span>
              </div>
            ))
          ) : rows[0][hover] ? (
            <SingleDay point={rows[0][hover]!.point} metric={metric} />
          ) : (
            <p className="text-muted">Nothing held yet</p>
          )}
        </div>
      )}
      {last && (
        <p className="mt-2 text-xs text-muted">
          Latest:{" "}
          <span className="font-medium text-foreground">
            {format(last.v, metric)}
          </span>{" "}
          on {shortDate(dates[last.i])}
          {zeroInRange && " · dashed line = break-even"}
        </p>
      )}
    </>
  );
}

function SingleDay({
  point: p,
  metric,
}: {
  point: PnlPoint;
  metric: PnlMetric;
}) {
  const total = p.realizedPnl + p.unrealizedPnl;
  return (
    <>
      <TipRow
        label="Total P/L"
        value={signedMoney(total)}
        strong={metric === "pnl"}
      />
      <TipRow
        label="Gain % vs cost"
        value={
          p.totalCost > 0 ? pct((p.unrealizedPnl / p.totalCost) * 100) : "—"
        }
        strong={metric === "gainPct"}
      />
      <TipRow
        label="Total return %"
        value={p.invested > 0 ? pct((total / p.invested) * 100) : "—"}
        strong={metric === "returnPct"}
      />
      <TipRow
        label="Market value"
        value={money(p.marketValue)}
        strong={metric === "value"}
      />
      <TipRow label="Cost of shares held" value={money(p.totalCost)} />
      <TipRow label="Realized so far" value={signedMoney(p.realizedPnl)} />
    </>
  );
}

function TipRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3 py-0.5">
      <span className={strong ? "text-foreground" : "text-muted"}>{label}</span>
      <span
        className={`tabular-nums text-foreground ${strong ? "font-semibold" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}

function ChartTable({
  lines,
  rows,
  dates,
  metric,
  multi,
}: {
  lines: PnlLine[];
  rows: Row[][];
  dates: string[];
  metric: PnlMetric;
  multi: boolean;
}) {
  const order = dates.map((_, i) => i).reverse();
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-link">Show as a table</summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-border">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-surface-muted text-left text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">Day</th>
              {multi ? (
                lines.map((l) => (
                  <th key={l.key} className="px-3 py-2 text-right font-medium">
                    {l.label}
                  </th>
                ))
              ) : (
                <>
                  <th className="px-3 py-2 text-right font-medium">
                    Total P/L
                  </th>
                  <th className="px-3 py-2 text-right font-medium">
                    Gain % vs cost
                  </th>
                  <th className="px-3 py-2 text-right font-medium">
                    Total return %
                  </th>
                  <th className="px-3 py-2 text-right font-medium">
                    Market value
                  </th>
                  <th className="px-3 py-2 text-right font-medium">Cost</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border tabular-nums">
            {order.map((i) => (
              <tr key={dates[i]}>
                <td className="px-3 py-1.5">{shortDate(dates[i])}</td>
                {multi ? (
                  rows.map((row, k) => (
                    <td key={lines[k].key} className="px-3 py-1.5 text-right">
                      {format(row[i]?.value ?? null, metric)}
                    </td>
                  ))
                ) : (
                  <SingleRow row={rows[0][i]} />
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {multi && (
        <p className="mt-1 text-xs text-muted">
          Showing {METRICS.find((m) => m.value === metric)?.label}.
        </p>
      )}
    </details>
  );
}

function SingleRow({ row }: { row: Row }) {
  if (!row)
    return (
      <td colSpan={5} className="px-3 py-1.5 text-right text-muted">
        —
      </td>
    );
  const p = row.point;
  return (
    <>
      <td className="px-3 py-1.5 text-right">
        {format(valueOf(p, "pnl"), "pnl")}
      </td>
      <td className="px-3 py-1.5 text-right">
        {format(valueOf(p, "gainPct"), "gainPct")}
      </td>
      <td className="px-3 py-1.5 text-right">
        {format(valueOf(p, "returnPct"), "returnPct")}
      </td>
      <td className="px-3 py-1.5 text-right">{money(p.marketValue)}</td>
      <td className="px-3 py-1.5 text-right">{money(p.totalCost)}</td>
    </>
  );
}
