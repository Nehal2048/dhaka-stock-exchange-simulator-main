"use client";

// Feature 3: Listed Companies Directory · Owner: Tahmid · Sprint 1
// Each symbol links to /companies/[symbol], which is Jubair's page (Feature 5).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  api,
  ApiError,
  token,
  type Company,
  type User,
} from "@/lib/api";
import { SiteHeader } from "./components/site-header";

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; user: User; companies: Company[] };

const number = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

const categoryStyles: Record<Company["category"], string> = {
  A: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  B: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  N: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  Z: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

export function MarketDashboard() {
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [query, setQuery] = useState("");
  const [sector, setSector] = useState("");

  useEffect(() => {
    if (!token.get()) {
      router.replace("/login");
      return;
    }
    Promise.all([api.me(), api.companies()])
      .then(([user, companies]) => setState({ status: "ready", user, companies }))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) {
          token.clear();
          router.replace("/login");
          return;
        }
        setState({
          status: "error",
          message: err instanceof Error ? err.message : "Something went wrong",
        });
      });
  }, [router]);

  const companies = useMemo(
    () => (state.status === "ready" ? state.companies : []),
    [state],
  );
  const sectors = useMemo(
    () => [...new Set(companies.map((c) => c.sector))].sort(),
    [companies],
  );
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companies.filter(
      (c) =>
        (!sector || c.sector === sector) &&
        (!q ||
          c.symbol.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q)),
    );
  }, [companies, query, sector]);

  if (state.status === "loading") {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        Loading market data…
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm text-red-600 dark:text-red-400">{state.message}</p>
        <button
          onClick={() => location.reload()}
          className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col bg-zinc-50 dark:bg-zinc-950">
      <SiteHeader userName={state.user.name} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          Listed companies
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Reference data for companies on the Dhaka Stock Exchange.
        </p>

        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Companies" value={companies.length} />
          <Stat label="Sectors" value={sectors.length} />
          <Stat
            label="A category"
            value={companies.filter((c) => c.category === "A").length}
          />
          <Stat
            label="Marginable"
            value={companies.filter((c) => c.marginable).length}
          />
        </dl>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by symbol or name"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 sm:max-w-xs dark:border-zinc-700 dark:bg-zinc-900"
          />
          <select
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600 dark:border-zinc-700 dark:bg-zinc-900"
          >
            <option value="">All sectors</option>
            {sectors.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="mt-4 overflow-x-auto rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-zinc-50 text-left text-xs font-medium uppercase tracking-wide text-zinc-500 dark:bg-zinc-800/50 dark:text-zinc-400">
              <tr>
                <Th>Symbol</Th>
                <Th>Company</Th>
                <Th>Sector</Th>
                <Th>Cat.</Th>
                <Th numeric>Listed</Th>
                <Th numeric>Face value</Th>
                <Th numeric>Shares (mn)</Th>
                <Th numeric>EPS</Th>
                <Th numeric>NAV / share</Th>
                <Th numeric>Last div. %</Th>
                <Th>Margin</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {visible.map((c) => (
                <tr
                  key={c.symbol}
                  className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                >
                  <Td className="font-mono font-semibold">
                    <Link
                      href={`/companies/${c.symbol}`}
                      className="text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {c.symbol}
                    </Link>
                  </Td>
                  <Td>{c.name}</Td>
                  <Td className="text-zinc-600 dark:text-zinc-400">
                    {c.sector}
                  </Td>
                  <Td>
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold ${categoryStyles[c.category]}`}
                    >
                      {c.category}
                    </span>
                  </Td>
                  <Td numeric>{c.listing_year}</Td>
                  <Td numeric>{number.format(c.face_value)}</Td>
                  <Td numeric>{number.format(c.shares_outstanding_mn)}</Td>
                  <Td
                    numeric
                    className={c.eps < 0 ? "text-red-600 dark:text-red-400" : ""}
                  >
                    {number.format(c.eps)}
                  </Td>
                  <Td numeric>{number.format(c.nav_per_share)}</Td>
                  <Td numeric>{number.format(c.last_dividend_pct)}</Td>
                  <Td>{c.marginable ? "Yes" : "No"}</Td>
                </tr>
              ))}
              {visible.length === 0 && (
                <tr>
                  <td
                    colSpan={11}
                    className="px-4 py-10 text-center text-zinc-500"
                  >
                    {companies.length === 0
                      ? "No companies in the database yet."
                      : "No companies match your filters."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
      <dt className="text-xs text-zinc-500 dark:text-zinc-400">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Th({
  children,
  numeric,
}: {
  children: React.ReactNode;
  numeric?: boolean;
}) {
  return (
    <th className={`px-4 py-3 ${numeric ? "text-right" : ""}`}>{children}</th>
  );
}

function Td({
  children,
  numeric,
  className = "",
}: {
  children: React.ReactNode;
  numeric?: boolean;
  className?: string;
}) {
  return (
    <td
      className={`whitespace-nowrap px-4 py-3 ${numeric ? "text-right tabular-nums" : ""} ${className}`}
    >
      {children}
    </td>
  );
}
