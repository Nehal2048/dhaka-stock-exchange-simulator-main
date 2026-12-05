'use client';

// Feature 13: Stock Comparison Chart · Owner: Jubair
import { useMemo, useState } from 'react';
import type { ComparedCompany } from '@/lib/compare-api';

export type CompareMetric = 'return' | 'close' | 'volume';

export const SERIES_COLORS = [
  '#2563eb', // blue
  '#16a34a', // green
  '#d97706', // amber
  '#9333ea', // purple
];

const num2 = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const whole = new Intl.NumberFormat('en-IN');

interface SeriesPoint {
  date: string;
  value: number;
}

interface ChartSeries {
  symbol: string;
  color: string;
  points: SeriesPoint[];
}

export function CompareChart({
  companies,
  days,
  metric,
}: {
  companies: ComparedCompany[];
  days: number;
  metric: CompareMetric;
}) {
  const [hoverDate, setHoverDate] = useState<string | null>(null);

  const { allDates, series, minVal, maxVal } = useMemo(() => {
    // Find latest date across selected companies so all series align on one window
    let latestDate = '';
    for (const c of companies) {
      const last = c.history[c.history.length - 1]?.date ?? '';
      if (last > latestDate) latestDate = last;
    }

    let cutoff = '';
    if (latestDate) {
      const since = new Date(latestDate);
      since.setDate(since.getDate() - days);
      cutoff = since.toISOString().slice(0, 10);
    }

    const dateSet = new Set<string>();
    const builtSeries: ChartSeries[] = companies.map((c, idx) => {
      const sliced = cutoff
        ? c.history.filter((pt) => pt.date > cutoff)
        : c.history;
      const baseClose = sliced[0]?.close ?? 0;

      const points: SeriesPoint[] = sliced.map((pt) => {
        dateSet.add(pt.date);
        let value = pt.close;
        if (metric === 'return') {
          value = baseClose > 0 ? ((pt.close - baseClose) / baseClose) * 100 : 0;
        } else if (metric === 'volume') {
          value = pt.volume;
        }
        return { date: pt.date, value };
      });

      return {
        symbol: c.symbol,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        points,
      };
    });

    const sortedDates = Array.from(dateSet).sort();
    const values = builtSeries.flatMap((s) => s.points.map((p) => p.value));

    if (values.length === 0) {
      return { allDates: [], series: builtSeries, minVal: 0, maxVal: 1 };
    }

    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const pad = rawMax === rawMin ? Math.max(Math.abs(rawMax) * 0.1, 1) : (rawMax - rawMin) * 0.08;

    return {
      allDates: sortedDates,
      series: builtSeries,
      minVal: rawMin - pad,
      maxVal: rawMax + pad,
    };
  }, [companies, days, metric]);

  if (allDates.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted">
        No historical price data available for the selected range.
      </div>
    );
  }

  const width = 840;
  const height = 280;
  const padLeft = 64;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const dateIndexMap = new Map<string, number>();
  allDates.forEach((d, i) => dateIndexMap.set(d, i));

  const xOf = (date: string) => {
    const idx = dateIndexMap.get(date) ?? 0;
    if (allDates.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (allDates.length - 1)) * plotW;
  };

  const yOf = (val: number) =>
    padTop + plotH - ((val - minVal) / (maxVal - minVal)) * plotH;

  const formatY = (val: number) => {
    if (metric === 'return') return `${val >= 0 ? '+' : ''}${num2.format(val)}%`;
    if (metric === 'volume') {
      if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
      if (val >= 1_000) return `${(val / 1_000).toFixed(0)}K`;
      return whole.format(Math.round(val));
    }
    return num2.format(val);
  };

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map(
    (t) => minVal + t * (maxVal - minVal),
  );

  const handlePointer = (clientX: number, rect: DOMRect) => {
    const relX = ((clientX - rect.left) / rect.width) * width;
    const clamped = Math.min(Math.max(relX - padLeft, 0), plotW);
    const ratio = plotW > 0 ? clamped / plotW : 0;
    const idx = Math.round(ratio * (allDates.length - 1));
    setHoverDate(allDates[idx] ?? null);
  };

  const activeDate = hoverDate ?? allDates[allDates.length - 1];
  const activeValues = series.map((s) => {
    const pt = s.points.find((p) => p.date === activeDate);
    return { symbol: s.symbol, color: s.color, value: pt?.value ?? null };
  });

  return (
    <div className="space-y-3">
      {/* Legend + Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {activeValues.map((item) => (
            <div key={item.symbol} className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="font-mono font-semibold text-foreground">
                {item.symbol}
              </span>
              <span className="tabular-nums text-muted">
                {item.value !== null ? formatY(item.value) : '—'}
              </span>
            </div>
          ))}
        </div>
        <span className="tabular-nums text-muted">
          {new Date(activeDate).toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })}
        </span>
      </div>

      {/* SVG Plot */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-72 w-full select-none"
          onMouseMove={(e) =>
            handlePointer(e.clientX, e.currentTarget.getBoundingClientRect())
          }
          onMouseLeave={() => setHoverDate(null)}
          onTouchMove={(e) => {
            if (e.touches[0]) {
              handlePointer(
                e.touches[0].clientX,
                e.currentTarget.getBoundingClientRect(),
              );
            }
          }}
        >
          {/* Horizontal gridlines + Y-axis labels */}
          {gridTicks.map((tick, i) => {
            const y = yOf(tick);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-border"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="currentColor"
                  className="fill-muted text-[11px]"
                >
                  {formatY(tick)}
                </text>
              </g>
            );
          })}

          {/* 0% baseline for normalized return */}
          {metric === 'return' && minVal < 0 && maxVal > 0 && (
            <line
              x1={padLeft}
              y1={yOf(0)}
              x2={width - padRight}
              y2={yOf(0)}
              stroke="currentColor"
              className="text-muted"
              strokeWidth="1"
            />
          )}

          {/* Hover vertical line */}
          {hoverDate && (
            <line
              x1={xOf(hoverDate)}
              y1={padTop}
              x2={xOf(hoverDate)}
              y2={padTop + plotH}
              stroke="currentColor"
              className="text-border-strong"
              strokeWidth="1"
            />
          )}

          {/* Company lines */}
          {series.map((s) => {
            if (s.points.length === 0) return null;
            const path = s.points
              .map(
                (pt, i) =>
                  `${i === 0 ? 'M' : 'L'} ${xOf(pt.date).toFixed(1)} ${yOf(pt.value).toFixed(1)}`,
              )
              .join(' ');
            const activePt = s.points.find((p) => p.date === activeDate);

            return (
              <g key={s.symbol}>
                <path
                  d={path}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.25"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {activePt && (
                  <circle
                    cx={xOf(activePt.date)}
                    cy={yOf(activePt.value)}
                    r="4"
                    fill={s.color}
                  />
                )}
              </g>
            );
          })}

          {/* X-axis dates */}
          {[
            allDates[0],
            allDates[Math.floor(allDates.length / 2)],
            allDates[allDates.length - 1],
          ].map((d, idx) => (
            <text
              key={`${d}-${idx}`}
              x={idx === 0 ? padLeft : idx === 2 ? width - padRight : padLeft + plotW / 2}
              y={height - 6}
              textAnchor={idx === 0 ? 'start' : idx === 2 ? 'end' : 'middle'}
              fill="currentColor"
              className="fill-muted text-[11px]"
            >
              {new Date(d).toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
              })}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}