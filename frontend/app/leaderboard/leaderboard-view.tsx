"use client";

import { useState } from "react";
import { leaderboardLimit, type Leaderboard, type LeaderboardEntry, type LeaderboardSort } from "@/lib/leaderboard-api";
import { useLeaderboard } from "./use-leaderboard";

const categories = {
  returnPct: "Portfolio Return %",
  totalPnl: "Total Profit / Loss",
  portfolioValue: "Portfolio Value",
};
const sorts = Object.keys(categories) as LeaderboardSort[];
const money = new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT", currencyDisplay: "code",
  minimumFractionDigits: 2, maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("en-BD", { style: "percent",
  minimumFractionDigits: 2, maximumFractionDigits: 2 });
const timeFormat = new Intl.DateTimeFormat("en-BD", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });

const panel = "rounded-xl border border-border bg-surface";
const secondary = "rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm font-medium hover:bg-surface-muted disabled:opacity-60";
const places = [
  { rank: 1, label: "First place", paint: "border-gold bg-surface-muted", badge: "bg-gold text-dark-text" },
  { rank: 2, label: "Second place", paint: "border-border-strong bg-surface", badge: "bg-surface-muted text-foreground" },
  { rank: 3, label: "Third place", paint: "border-border bg-surface", badge: "bg-surface-muted text-foreground" },
];

function Metric({ value, sort }: { value: number | null; sort: LeaderboardSort }) {
  if (value === null) return <span className="text-muted" aria-label="Unavailable" title="Unavailable">—</span>;
  const signed = sort !== "portfolioValue";
  const color = signed && value > 0 ? "text-success" : signed && value < 0 ? "text-danger" : "";
  const formatted = sort === "returnPct" ? percent.format(value / 100) : money.format(value);
  return <span className={`whitespace-nowrap tabular-nums ${color}`}>{signed && value > 0 ? "+" : ""}{formatted}</span>;
}

export function LeaderboardView() {
  const [sort, setSort] = useState<LeaderboardSort>("returnPct");
  return <div className="mt-5 space-y-5">
    <div role="group" aria-label="Ranking category" className="flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1 sm:w-fit">
      {sorts.map(option => <button key={option} type="button" aria-pressed={sort === option}
        onClick={() => setSort(option)}
        className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap sm:flex-none ${sort === option
          ? "bg-primary text-primary-foreground" : "text-muted hover:bg-surface-muted hover:text-foreground"}`}>
        {categories[option]}
      </button>)}
    </div>
    <Rankings key={sort} sort={sort} showEquity={() => setSort("portfolioValue")} />
  </div>;
}

function Rankings({ sort, showEquity }: { sort: LeaderboardSort; showEquity: () => void }) {
  const { result, error, pending, restricted, refresh } = useLeaderboard(sort);
  const timestamp = result && new Date(result.updatedAt);
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="text-sm text-muted">
        {timestamp && !Number.isNaN(timestamp.getTime()) && <p>
          {result.status === "ready" ? "Last calculated " : "Attempt calculated "}
          <time dateTime={result.updatedAt}>{timeFormat.format(timestamp)} (Dhaka)</time>
        </p>}
        {pending && <p role="status">{result ? "Refreshing rankings…" : "Loading rankings…"}</p>}
      </div>
      {!restricted && <button className={secondary} type="button" onClick={refresh} disabled={pending}>Refresh rankings</button>}
    </div>
    {error && <p role="alert" className={`${panel} border-danger-border p-4 text-sm text-danger`}>{error}</p>}
    {result && <PersonalRanking result={result} sort={sort} />}
    {result?.status === "unavailable" && <section aria-labelledby="ranking-unavailable" className={`${panel} p-5`}>
      <h2 id="ranking-unavailable" className="text-lg font-semibold">{categories[sort]} rankings unavailable</h2>
      <p className="mt-1 text-sm text-muted">Some portfolio histories are incomplete, so this category cannot be ranked reliably.</p>
      <button type="button" onClick={showEquity} className={`mt-4 ${secondary}`}>View Portfolio Value</button>
    </section>}
    {result?.status === "ready" && (result.entries.length ? <>
      {result.dataQuality === "realizedPnlTruncated" &&
        <p className="text-sm text-muted">Some portfolio histories are incomplete. A dash marks an unavailable return or profit/loss value.</p>}
      <Podium entries={result.entries} sort={sort} />
      <RankingTable entries={result.entries} sort={sort} />
    </> : <p className={`${panel} p-5 text-sm text-muted`}>No eligible traders are ranked yet.</p>)}
  </div>;
}

function PersonalRanking({ result, sort }: { result: Leaderboard; sort: LeaderboardSort }) {
  const { me, meStatus, entries } = result;
  return <section aria-labelledby="personal-ranking" className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted p-4 sm:px-5">
    <div>
      <h2 id="personal-ranking" className="font-semibold">Your global rank</h2>
      {meStatus === "ineligible" && <p className="mt-1 text-sm text-muted">Your account is ineligible for this leaderboard.</p>}
      {meStatus === "unranked" && <p className="mt-1 text-sm text-muted">
        {result.status === "unavailable" ? "Your rank is unavailable in this category." : "You are currently unranked."}
      </p>}
      {meStatus === "ranked" && me && !entries.some(entry => entry.isMe) && <p className="mt-1 text-sm text-muted">Outside the displayed entries</p>}
    </div>
    {meStatus === "ranked" && me && <p className="flex flex-wrap items-baseline gap-x-3">
      <strong className="text-2xl tracking-tight tabular-nums">#{me.rank}</strong>
      <Metric value={me[sort]} sort={sort} />
    </p>}
  </section>;
}

function Podium({ entries, sort }: { entries: LeaderboardEntry[]; sort: LeaderboardSort }) {
  const placed = places.map(place => ({ ...place, traders: entries.filter(entry => entry.rank === place.rank) }))
    .filter(place => place.traders.length > 0);
  if (!placed.length) return null;
  return <section aria-labelledby="podium">
    <h2 id="podium" className="mb-2 text-lg font-semibold">Podium</h2>
    <div className="grid gap-3 sm:grid-cols-3">
      {placed.map(place => <article key={place.rank} aria-label={place.label} className={`min-w-0 rounded-xl border p-4 ${place.paint}`}>
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <span className={`grid size-7 place-items-center rounded-full font-semibold ${place.badge}`} aria-hidden>{place.rank}</span>
          {place.label}{place.traders.length > 1 ? " · Shared" : ""}
        </h3>
        <ul className="mt-3 space-y-2">
          {place.traders.slice(0, 3).map((entry, index) => <li key={index} className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="min-w-0 break-words font-semibold [overflow-wrap:anywhere]">{entry.name}{entry.isMe && <span className="text-xs text-muted"> (you)</span>}</span>
            <span className="text-sm"><Metric value={entry[sort]} sort={sort} /></span>
          </li>)}
        </ul>
        {place.traders.length > 3 && <p className="mt-2 text-xs text-muted">{place.traders.length - 3} more at this rank in the table</p>}
      </article>)}
    </div>
  </section>;
}

function RankingTable({ entries, sort }: { entries: LeaderboardEntry[]; sort: LeaderboardSort }) {
  return <section aria-labelledby="ranking-table" className={`${panel} overflow-hidden`}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-4 sm:px-5">
      <h2 id="ranking-table" className="text-lg font-semibold">Rankings</h2>
      <p className="text-sm text-muted">{entries.length} {entries.length === 1 ? "entry" : "entries"} · Up to {leaderboardLimit}</p>
    </div>
    <table aria-labelledby="ranking-table" className="w-full table-fixed text-left text-sm">
      <thead className="border-y border-border bg-surface-muted text-xs text-muted">
        <tr>
          <th scope="col" className="w-14 px-3 py-3 sm:w-20 sm:px-5">Rank</th>
          <th scope="col" className="px-2 py-3">Trader</th>
          {sorts.map(metric => <th key={metric} scope="col" aria-sort={metric === sort ? "descending" : "none"}
            className={`hidden w-[19%] px-2 py-3 text-right last:pr-5 md:table-cell ${metric === sort ? "font-semibold text-foreground" : ""}`}>
            {categories[metric]}
          </th>)}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {entries.map((entry, index) => <tr key={index} className={entry.isMe ? "bg-surface-muted" : ""}>
          <td className="px-3 py-3 align-top font-semibold tabular-nums sm:px-5">#{entry.rank}</td>
          <th scope="row" className="px-2 py-3 pr-4 text-left align-top font-medium [overflow-wrap:anywhere] md:pr-2">
            {entry.name}{entry.isMe && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">You</span>}
            <dl className="mt-2 space-y-1 text-xs font-normal md:hidden">
              {sorts.map(metric => <div key={metric} className="flex flex-wrap justify-between gap-x-2">
                <dt className="text-muted">{categories[metric]}</dt>
                <dd><Metric value={entry[metric]} sort={metric} /></dd>
              </div>)}
            </dl>
          </th>
          {sorts.map(metric => <td key={metric} className="hidden px-2 py-3 text-right align-top last:pr-5 md:table-cell">
            <Metric value={entry[metric]} sort={metric} />
          </td>)}
        </tr>)}
      </tbody>
    </table>
  </section>;
}
