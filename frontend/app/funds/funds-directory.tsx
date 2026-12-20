"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Fund, FundType, fundsApi } from "../../lib/funds-api";

type FilterType = "all" | FundType;

function formatCurrency(value: number | null) {
  return value === null ? "—" : `৳${value.toFixed(2)}`;
}

function formatPercent(value: number | null, signed = false) {
  if (value === null) return "—";
  const prefix = signed && value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(2)}%`;
}

function formatTypeLabel(type: FundType) {
  return type === "etf" ? "ETF" : "Mutual Fund";
}

export function FundsDirectory() {
  const [funds, setFunds] = useState<Fund[]>([]);
  const [typeFilter, setTypeFilter] = useState<FilterType>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;

    async function fetchFunds() {
      setLoading(true);
      setError("");
      try {
        const data = await fundsApi.getAll(
          typeFilter === "all" ? undefined : typeFilter,
          debouncedQuery || undefined
        );
        if (!cancelled) setFunds(data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load funds."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    fetchFunds();
    return () => {
      cancelled = true;
    };
  }, [typeFilter, debouncedQuery]);

  const tabs: { value: FilterType; label: string }[] = [
    { value: "all", label: "All Funds" },
    { value: "mutual_fund", label: "Mutual Funds" },
    { value: "etf", label: "ETFs" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          {tabs.map((tab) => {
            const active = typeFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setTypeFilter(tab.value)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search symbol, name, or manager..."
          className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none sm:w-80"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-muted">Loading funds...</p>
      ) : funds.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-8 text-center text-sm text-muted">
          No mutual funds or ETFs match your current filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface-muted text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">Fund</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Manager</th>
                <th className="px-4 py-3 text-right font-medium">NAV</th>
                <th className="px-4 py-3 text-right font-medium">Market Price</th>
                <th className="px-4 py-3 text-right font-medium">Disc. / Prem.</th>
                <th className="px-4 py-3 text-right font-medium">Expense Ratio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {funds.map((fund) => {
                const isDiscount =
                  fund.discountPct !== null && fund.discountPct < 0;
                const isPremium =
                  fund.discountPct !== null && fund.discountPct > 0;

                return (
                  <tr
                    key={fund.symbol}
                    className="transition hover:bg-surface-muted/60"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/funds/${encodeURIComponent(fund.symbol)}`}
                        className="font-semibold text-link hover:underline"
                      >
                        {fund.symbol}
                      </Link>
                      <div className="text-xs text-muted">{fund.name}</div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground">
                        {formatTypeLabel(fund.type)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {fund.manager ?? "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono">
                      {formatCurrency(fund.nav)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono">
                      {formatCurrency(fund.marketPrice)}
                    </td>
                    <td
                      className={`whitespace-nowrap px-4 py-3 text-right font-mono font-medium ${
                        isDiscount
                          ? "text-emerald-600 dark:text-emerald-400"
                          : isPremium
                          ? "text-danger"
                          : "text-muted"
                      }`}
                    >
                      {formatPercent(fund.discountPct, true)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-muted">
                      {formatPercent(fund.expenseRatio)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}