"use client";

// Feature 10: Portfolio Profit and Loss Analysis · Owner: Nehal · Sprint 3
// Total P/L (realized + unrealized) per trading day, UML PnlPoint. One line, so no legend:
// the card title names it. Hover (or touch) shows that day's figures; a table view is below.
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { PnlPoint } from "@/lib/portfolio-api";
import { money } from "@/lib/trade-api";

const HEIGHT = 260;
const PAD = { top: 16, right: 16, bottom: 28, left: 72 };

const signed = (v: number) => `${v > 0 ? "+" : ""}${money(v)}`;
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

export function PnlChart({ points }: { points: PnlPoint[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(280, Math.round(entry.contentRect.width))),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const data = useMemo(
    () => points.map((p) => ({ ...p, total: p.realizedPnl + p.unrealizedPnl })),
    [points],
  );

  const chart = useMemo(() => {
    if (data.length < 2) return null;
    const values = data.map((d) => d.total);
    let min = Math.min(0, ...values);
    let max = Math.max(0, ...values);
    if (min === max) max = min + 1;
    const pad = (max - min) * 0.08;
    min -= min < 0 ? pad : 0;
    max += pad;
    const plotW = width - PAD.left - PAD.right;
    const plotH = HEIGHT - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (i / (data.length - 1)) * plotW;
    const y = (v: number) => PAD.top + ((max - v) / (max - min)) * plotH;
    const ticks = Array.from(
      { length: 4 },
      (_, i) => min + ((max - min) * i) / 3,
    );
    const path = data
      .map(
        (d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.total).toFixed(1)}`,
      )
      .join("");
    const labels = [0, Math.floor((data.length - 1) / 2), data.length - 1];
    return { x, y, ticks, path, labels, plotW };
  }, [data, width]);

  if (!chart)
    return (
      <p className="py-10 text-center text-sm text-muted">
        Not enough trading days in this range yet. Try a longer range.
      </p>
    );

  const { x, y, ticks, path, labels, plotW } = chart;
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left - PAD.left;
    const i = Math.round((px / plotW) * (data.length - 1));
    setHover(Math.min(data.length - 1, Math.max(0, i)));
  };
  const h = hover === null ? null : data[hover];
  const last = data[data.length - 1];

  return (
    <div>
      <div ref={box} className="relative">
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Total P/L from ${shortDate(data[0].date)} to ${shortDate(last.date)}, now ${signed(last.total)}`}
          className="block touch-none select-none"
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={() => setHover(null)}
        >
          {/* Recessive grid and axis labels */}
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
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
                {compact(t)}
              </text>
            </g>
          ))}
          {/* Break-even line */}
          <line
            x1={PAD.left}
            x2={width - PAD.right}
            y1={y(0)}
            y2={y(0)}
            stroke="var(--muted)"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
          {labels.map((i, n) => (
            <text
              key={i}
              x={x(i)}
              y={HEIGHT - 8}
              textAnchor={n === 0 ? "start" : n === 2 ? "end" : "middle"}
              fontSize={11}
              fill="var(--muted)"
            >
              {shortDate(data[i].date)}
            </text>
          ))}
          <path
            d={path}
            fill="none"
            stroke="var(--primary)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {/* Latest value, labelled directly */}
          <circle
            cx={x(data.length - 1)}
            cy={y(last.total)}
            r={4}
            fill="var(--primary)"
            stroke="var(--surface)"
            strokeWidth={2}
          />
          {h && hover !== null && (
            <g pointerEvents="none">
              <line
                x1={x(hover)}
                x2={x(hover)}
                y1={PAD.top}
                y2={HEIGHT - PAD.bottom}
                stroke="var(--border-strong)"
                strokeWidth={1}
              />
              <circle
                cx={x(hover)}
                cy={y(h.total)}
                r={5}
                fill="var(--primary)"
                stroke="var(--surface)"
                strokeWidth={2}
              />
            </g>
          )}
        </svg>
        {h && hover !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 w-52 rounded-lg border border-border bg-surface p-3 text-xs shadow-lg"
            style={
              x(hover) > width / 2
                ? { right: width - x(hover) + 12 }
                : { left: x(hover) + 12 }
            }
          >
            <p className="mb-1.5 font-medium text-foreground">
              {new Date(`${h.date}T00:00:00`).toLocaleDateString("en-GB", {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
            <Row label="Total P/L" value={signed(h.total)} strong />
            <Row label="Unrealized" value={signed(h.unrealizedPnl)} />
            <Row label="Realized" value={signed(h.realizedPnl)} />
            <Row label="Market value" value={money(h.marketValue)} />
            <Row label="Cost" value={money(h.totalCost)} />
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        Latest:{" "}
        <span className="font-medium text-foreground">
          {signed(last.total)}
        </span>{" "}
        on {shortDate(last.date)} · dashed line = break-even
      </p>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-link">Show as a table</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-surface-muted text-left text-muted">
              <tr>
                <th className="px-3 py-2 font-medium">Day</th>
                <th className="px-3 py-2 text-right font-medium">Total P/L</th>
                <th className="px-3 py-2 text-right font-medium">Unrealized</th>
                <th className="px-3 py-2 text-right font-medium">Realized</th>
                <th className="px-3 py-2 text-right font-medium">
                  Market value
                </th>
                <th className="px-3 py-2 text-right font-medium">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {[...data].reverse().map((d) => (
                <tr key={d.date}>
                  <td className="px-3 py-1.5">{shortDate(d.date)}</td>
                  <td className="px-3 py-1.5 text-right">{signed(d.total)}</td>
                  <td className="px-3 py-1.5 text-right">
                    {signed(d.unrealizedPnl)}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {signed(d.realizedPnl)}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {money(d.marketValue)}
                  </td>
                  <td className="px-3 py-1.5 text-right">
                    {money(d.totalCost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function Row({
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
      <span className="text-muted">{label}</span>
      <span
        className={`tabular-nums text-foreground ${strong ? "font-semibold" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}
