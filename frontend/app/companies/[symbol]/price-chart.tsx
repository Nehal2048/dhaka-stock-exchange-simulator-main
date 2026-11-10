'use client';

// Feature 5 (Jubair) · Price chart: line or candlestick, with volume bars underneath.
// Hover with a mouse, or touch and drag with a finger, to see each day's values.
import { useMemo, useState } from 'react';
import type { PriceHistory } from '@/lib/company-details-api';

export type Metric = 'close' | 'trades' | 'volume';
export type ChartView = 'line' | 'candle';

const W = 800; // drawing width in SVG units (the chart stretches to fit)
const MAIN_H = 240;
const VOL_H = 70;

const bdt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const whole = new Intl.NumberFormat('en-IN');
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const dayMonth = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' });
const fullDate = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

const METRIC_LABEL: Record<Metric, string> = {
  close: 'Closing price',
  trades: 'Total trades',
  volume: 'Total volume',
};

export function PriceChart({
  data,
  metric,
  view,
}: {
  data: PriceHistory[];
  metric: Metric;
  view: ChartView;
}) {
  const [active, setActive] = useState<number | null>(null);
  const candles = metric === 'close' && view === 'candle';

  const geo = useMemo(() => {
    const value = (d: PriceHistory) => (metric === 'close' ? d.close : d[metric]);
    const lows = data.map((d) => (candles ? d.low : value(d)));
    const highs = data.map((d) => (candles ? d.high : value(d)));
    let lo = Math.min(...lows);
    let hi = Math.max(...highs);
    const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.05 || 1;
    lo = metric === 'close' ? lo - pad : Math.max(0, lo - pad);
    hi += pad;
    const step = W / Math.max(data.length, 1);
    const x = (i: number) => step * (i + 0.5);
    const y = (v: number) => MAIN_H - ((v - lo) / (hi - lo)) * MAIN_H;
    const maxVol = Math.max(...data.map((d) => d.volume), 1);
    const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(value(d)).toFixed(1)}`).join('');
    const ticks = [0.15, 0.5, 0.85].map((f) => lo + (hi - lo) * (1 - f));
    const labelEvery = Math.max(1, Math.ceil(data.length / 6));
    return { value, step, x, y, maxVol, line, ticks, labelEvery };
  }, [data, metric, candles]);

  if (data.length === 0) {
    return <p className="flex h-64 items-center justify-center text-muted">No price data for this period.</p>;
  }

  const format = (v: number) => (metric === 'close' ? `BDT ${bdt.format(v)}` : compact.format(v));

  // Which day is under the pointer (mouse or finger).
  function pick(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - box.left) / box.width;
    setActive(Math.min(data.length - 1, Math.max(0, Math.floor(ratio * data.length))));
  }

  const a = active !== null ? data[active] : null;
  const prev = active !== null && active > 0 ? data[active - 1] : null;
  const dayChange = a && prev ? a.close - prev.close : null;
  const leftPct = active !== null ? (geo.x(active) / W) * 100 : 0;

  return (
    <figure className="select-none">
      <figcaption className="sr-only">
        {METRIC_LABEL[metric]} from {data[0].date} to {data[data.length - 1].date}
      </figcaption>
      <div className="flex gap-2">
        {/* Value axis */}
        <div className="relative w-16 shrink-0 text-right text-xs tabular-nums text-muted" style={{ height: MAIN_H }}>
          {geo.ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(geo.y(t) / MAIN_H) * 100}%` }}>
              {format(t)}
            </span>
          ))}
        </div>

        <div
          className="relative flex-1 cursor-crosshair"
          // pan-y keeps vertical page scrolling on phones; sideways drags move the crosshair.
          style={{ touchAction: 'pan-y' }}
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          role="img"
          aria-label={`${METRIC_LABEL[metric]} chart. Touch or hover to see daily values.`}
        >
          <svg viewBox={`0 0 ${W} ${MAIN_H}`} preserveAspectRatio="none" className="block w-full overflow-visible" style={{ height: MAIN_H }}>
            {geo.ticks.map((t) => (
              <line key={t} x1={0} x2={W} y1={geo.y(t)} y2={geo.y(t)} className="stroke-border" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            ))}
            {candles ? (
              data.map((d, i) => {
                const up = d.close >= d.open;
                const body = Math.max(Math.abs(geo.y(d.open) - geo.y(d.close)), 1);
                const width = Math.max(geo.step * 0.6, 1);
                return (
                  <g key={d.date} className={up ? 'fill-success stroke-success' : 'fill-danger stroke-danger'}>
                    <line x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(d.high)} y2={geo.y(d.low)} strokeWidth={1} vectorEffect="non-scaling-stroke" />
                    <rect x={geo.x(i) - width / 2} y={Math.min(geo.y(d.open), geo.y(d.close))} width={width} height={body} />
                  </g>
                );
              })
            ) : (
              <path d={geo.line} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            )}
            {a && (
              <line x1={geo.x(active!)} x2={geo.x(active!)} y1={0} y2={MAIN_H} className="stroke-muted" strokeDasharray="3 3" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            )}
          </svg>

          {/* Point marker (HTML so it stays round when the chart stretches) */}
          {a && !candles && (
            <span
              className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-primary"
              style={{ left: `${leftPct}%`, top: geo.y(geo.value(a)) }}
            />
          )}

          {/* Volume bars */}
          <svg viewBox={`0 0 ${W} ${VOL_H}`} preserveAspectRatio="none" className="mt-2 block w-full" style={{ height: VOL_H }}>
            {data.map((d, i) => {
              const h = (d.volume / geo.maxVol) * VOL_H;
              return (
                <rect
                  key={d.date}
                  x={geo.x(i) - Math.max(geo.step * 0.35, 0.5)}
                  y={VOL_H - h}
                  width={Math.max(geo.step * 0.7, 1)}
                  height={h}
                  className={i === active ? 'fill-foreground' : 'fill-border-strong'}
                />
              );
            })}
          </svg>

          {/* Values for the selected day */}
          {a && (
            <div
              className="pointer-events-none absolute top-1 z-10 w-max min-w-44 rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-md"
              style={leftPct > 55 ? { right: `${100 - leftPct}%`, marginRight: 10 } : { left: `${leftPct}%`, marginLeft: 10 }}
            >
              <p className="font-medium">{fullDate.format(new Date(a.date))}</p>
              <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 tabular-nums">
                <dt className="text-muted">Close</dt>
                <dd className="text-right font-semibold">BDT {bdt.format(a.close)}</dd>
                {dayChange !== null && (
                  <>
                    <dt className="text-muted">Change</dt>
                    <dd className={`text-right ${dayChange > 0 ? 'text-success' : dayChange < 0 ? 'text-danger' : ''}`}>
                      {dayChange > 0 ? '+' : ''}
                      {bdt.format(dayChange)} ({dayChange > 0 ? '+' : ''}
                      {bdt.format((dayChange / prev!.close) * 100)}%)
                    </dd>
                  </>
                )}
                <dt className="text-muted">Open</dt>
                <dd className="text-right">{bdt.format(a.open)}</dd>
                <dt className="text-muted">High</dt>
                <dd className="text-right">{bdt.format(a.high)}</dd>
                <dt className="text-muted">Low</dt>
                <dd className="text-right">{bdt.format(a.low)}</dd>
                <dt className="text-muted">Volume</dt>
                <dd className="text-right">{whole.format(a.volume)}</dd>
                <dt className="text-muted">Trades</dt>
                <dd className="text-right">{whole.format(a.trades)}</dd>
              </dl>
            </div>
          )}
        </div>
      </div>

      {/* Volume axis + date axis */}
      <div className="mt-1 flex gap-2 text-xs text-muted">
        <span className="w-16 shrink-0 text-right">Vol {compact.format(geo.maxVol)}</span>
        <div className="relative h-4 flex-1">
          {data.map((d, i) =>
            i % geo.labelEvery === 0 ? (
              <span key={d.date} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(geo.x(i) / W) * 100}%` }}>
                {dayMonth.format(new Date(d.date))}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </figure>
  );
}
