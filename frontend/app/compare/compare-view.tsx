'use client';

// Feature 13: Stock Comparison and Financial Ratios · Owner: Jubair
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ApiError, token } from '@/lib/api';
import {
  compareCompanies,
  getSelectableCompanies,
  type CompanyOption,
  type ComparedCompany,
} from '@/lib/compare-api';
import {
  CompareChart,
  SERIES_COLORS,
  type CompareMetric,
} from './compare-chart';

const RANGES = [
  { label: '1W', days: 7 },
  { label: '1M', days: 30 },
  { label: '3M', days: 91 },
  { label: '6M', days: 182 },
  { label: '1Y', days: 365 },
] as const;

const METRICS: { value: CompareMetric; label: string }[] = [
  { value: 'return', label: 'Return (%)' },
  { value: 'close', label: 'Closing Price' },
  { value: 'volume', label: 'Trading Volume' },
];

const num2 = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const whole = new Intl.NumberFormat('en-IN');
const money = (v: number | null) => (v == null ? '—' : `BDT ${num2.format(v)}`);
const mn = (v: number | null) => (v == null ? '—' : `BDT ${num2.format(v)} mn`);

export function CompareView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [catalog, setCatalog] = useState<CompanyOption[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [companies, setCompanies] = useState<ComparedCompany[]>([]);
  const [range, setRange] = useState<number>(91);
  const [metric, setMetric] = useState<CompareMetric>('return');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load company catalog once + seed initial symbols from URL or first 2 stocks
  useEffect(() => {
    if (!token.get()) {
      router.replace('/login');
      return;
    }

    getSelectableCompanies()
      .then((list) => {
        setCatalog(list);
        const fromUrl = (searchParams.get('symbols') ?? '')
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
          .slice(0, 4);

        if (fromUrl.length >= 2) {
          setSelected(fromUrl);
        } else if (list.length >= 2) {
          setSelected([list[0].symbol, list[1].symbol]);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace('/login');
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Failed to load companies',
        );
      });
  }, [router, searchParams]);

  // Fetch comparison data whenever 2–4 companies are selected
  useEffect(() => {
    if (selected.length < 2) {
      setCompanies([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    compareCompanies(selected, 365)
      .then((res) => {
        if (!cancelled) setCompanies(res.companies);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace('/login');
          return;
        }
        setError(
          err instanceof Error ? err.message : 'Failed to compare companies',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selected, router]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog
      .filter((c) => !selected.includes(c.symbol))
      .filter(
        (c) =>
          !q ||
          c.symbol.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.sector.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [catalog, selected, search]);

  const addSymbol = (symbol: string) => {
    if (selected.length >= 4 || selected.includes(symbol)) return;
    setSelected((prev) => [...prev, symbol]);
    setSearch('');
  };

  const removeSymbol = (symbol: string) => {
    setSelected((prev) => prev.filter((s) => s !== symbol));
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Stock Comparison &amp; Financial Ratios
        </h1>
        <p className="text-sm text-muted">
          Compare 2 to 4 DSE-listed companies side by side across historical
          performance, volume, and key valuation ratios.
        </p>
      </div>

      {/* Selector Card */}
      <section className="space-y-4 rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center gap-2">
          {selected.map((sym, idx) => (
            <span
              key={sym}
              className="inline-flex items-center gap-2 rounded-lg border border-border-strong bg-surface-muted px-3 py-1.5 text-sm font-medium text-foreground"
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length],
                }}
              />
              <span className="font-mono">{sym}</span>
              <button
                type="button"
                onClick={() => removeSymbol(sym)}
                aria-label={`Remove ${sym}`}
                className="text-muted hover:text-danger"
              >
                ×
              </button>
            </span>
          ))}
          <span className="text-xs text-muted">
            {selected.length}/4 selected (minimum 2)
          </span>
        </div>

        {selected.length < 4 && (
          <div className="relative max-w-md">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticker, company name, or sector to add…"
              className="w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
            {search.trim().length > 0 && (
              <div className="absolute z-10 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-lg">
                {filteredOptions.length === 0 ? (
                  <p className="p-3 text-sm text-muted">No matching companies.</p>
                ) : (
                  filteredOptions.map((opt) => (
                    <button
                      key={opt.symbol}
                      type="button"
                      onClick={() => addSymbol(opt.symbol)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-surface-muted"
                    >
                      <span>
                        <span className="font-mono font-semibold text-foreground">
                          {opt.symbol}
                        </span>{' '}
                        <span className="text-muted">— {opt.name}</span>
                      </span>
                      <span className="text-xs text-muted">{opt.sector}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        )}

        {selected.length < 2 && (
          <p className="text-sm text-muted">
            Add at least {2 - selected.length} more{' '}
            {2 - selected.length === 1 ? 'company' : 'companies'} to start
            comparing.
          </p>
        )}
      </section>

      {error && (
        <div className="rounded-lg border border-danger-border bg-danger-bg p-4 text-sm text-danger">
          {error}
        </div>
      )}

      {loading && (
        <p className="text-sm text-muted">Loading comparison data…</p>
      )}

      {!loading && companies.length >= 2 && (
        <>
          {/* Historical Comparison Chart */}
          <section className="space-y-4 rounded-xl border border-border bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-foreground">
                Historical Performance
              </h2>
              <div className="flex flex-wrap gap-2">
                <Segmented
                  options={METRICS}
                  value={metric}
                  onChange={setMetric}
                />
                <Segmented
                  options={RANGES.map((r) => ({
                    value: r.days,
                    label: r.label,
                  }))}
                  value={range}
                  onChange={setRange}
                />
              </div>
            </div>

            <CompareChart companies={companies} days={range} metric={metric} />
          </section>

          {/* Financial Ratios & Market Metrics Table */}
          <section className="overflow-hidden rounded-xl border border-border bg-surface">
            <div className="border-b border-border bg-surface-muted px-5 py-3">
              <h2 className="text-base font-semibold text-foreground">
                Side-by-Side Financial Ratios &amp; Market Metrics
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-surface-muted text-xs text-muted">
                  <tr>
                    <th className="px-4 py-3">Metric</th>
                    {companies.map((c, idx) => (
                      <th key={c.symbol} className="px-4 py-3 text-right">
                        <Link
                          href={`/companies/${c.symbol}`}
                          className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-link hover:underline"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{
                              backgroundColor:
                                SERIES_COLORS[idx % SERIES_COLORS.length],
                            }}
                          />
                          {c.symbol}
                        </Link>
                        <p className="truncate text-[11px] font-normal text-muted max-w-[160px] ml-auto">
                          {c.name}
                        </p>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  <CompareRow
                    label="Sector"
                    values={companies.map((c) => c.sector)}
                  />
                  <CompareRow
                    label="Category / Marginable"
                    values={companies.map(
                      (c) => `${c.category} · ${c.marginable ? 'Yes' : 'No'}`,
                    )}
                  />
                  <CompareRow
                    label="Last Traded Price (LTP)"
                    values={companies.map((c) => money(c.ltp))}
                  />
                  <CompareRow
                    label="Today's Change"
                    values={companies.map((c) =>
                      c.change != null && c.changePct != null
                        ? `${c.change > 0 ? '+' : ''}${num2.format(c.change)} (${c.changePct > 0 ? '+' : ''}${num2.format(c.changePct)}%)`
                        : '—',
                    )}
                    tones={companies.map((c) =>
                      (c.change ?? 0) > 0
                        ? 'success'
                        : (c.change ?? 0) < 0
                          ? 'danger'
                          : undefined,
                    )}
                  />
                  <CompareRow
                    label="1Y Return"
                    values={companies.map((c) =>
                      c.periodReturnPct != null
                        ? `${c.periodReturnPct > 0 ? '+' : ''}${num2.format(c.periodReturnPct)}%`
                        : '—',
                    )}
                    tones={companies.map((c) =>
                      (c.periodReturnPct ?? 0) > 0
                        ? 'success'
                        : (c.periodReturnPct ?? 0) < 0
                          ? 'danger'
                          : undefined,
                    )}
                  />
                  <CompareRow
                    label="Market Cap"
                    values={companies.map((c) => mn(c.marketCapMn))}
                  />
                  <CompareRow
                    label="P/E Ratio"
                    values={companies.map((c) =>
                      c.peRatio != null
                        ? `${num2.format(c.peRatio)}x`
                        : c.eps <= 0
                          ? 'N/A (loss)'
                          : '—',
                    )}
                  />
                  <CompareRow
                    label="P/B Ratio (Price / NAV)"
                    values={companies.map((c) =>
                      c.pbRatio != null ? `${num2.format(c.pbRatio)}x` : '—',
                    )}
                  />
                  <CompareRow
                    label="Dividend Yield"
                    values={companies.map((c) =>
                      c.dividendYieldPct != null
                        ? `${num2.format(c.dividendYieldPct)}%`
                        : '—',
                    )}
                  />
                  <CompareRow
                    label="Last Dividend"
                    values={companies.map(
                      (c) => `${num2.format(c.lastDividendPct)}%`,
                    )}
                  />
                  <CompareRow
                    label="EPS (TTM)"
                    values={companies.map((c) => money(c.eps))}
                    tones={companies.map((c) =>
                      c.eps < 0 ? 'danger' : undefined,
                    )}
                  />
                  <CompareRow
                    label="NAV / Share"
                    values={companies.map((c) => money(c.navPerShare))}
                  />
                  <CompareRow
                    label="52W High / Low"
                    values={companies.map(
                      (c) => `${money(c.week52High)} / ${money(c.week52Low)}`,
                    )}
                  />
                  <CompareRow
                    label="Latest Volume"
                    values={companies.map((c) =>
                      c.volume != null ? whole.format(c.volume) : '—',
                    )}
                  />
                  <CompareRow
                    label="Avg Daily Volume (1Y)"
                    values={companies.map((c) =>
                      c.avgDailyVolume != null
                        ? whole.format(c.avgDailyVolume)
                        : '—',
                    )}
                  />
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}

function CompareRow({
  label,
  values,
  tones,
}: {
  label: string;
  values: string[];
  tones?: Array<'success' | 'danger' | undefined>;
}) {
  return (
    <tr className="hover:bg-surface-muted">
      <th
        scope="row"
        className="px-4 py-2.5 font-medium text-muted whitespace-nowrap"
      >
        {label}
      </th>
      {values.map((val, i) => {
        const tone = tones?.[i];
        const cls =
          tone === 'success'
            ? 'text-success font-medium'
            : tone === 'danger'
              ? 'text-danger font-medium'
              : 'text-foreground';
        return (
          <td key={i} className={`px-4 py-2.5 text-right ${cls}`}>
            {val}
          </td>
        );
      })}
    </tr>
  );
}

function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="inline-flex rounded-lg border border-border-strong p-0.5">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-md px-2.5 py-1 text-xs transition ${
            value === o.value
              ? 'bg-surface-muted font-medium text-foreground'
              : 'text-muted hover:text-foreground'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}