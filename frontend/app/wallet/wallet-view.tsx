"use client";
import Link from "next/link";
import { WalletAccessBoundary } from "./wallet-access-boundary";
import { WalletHistoryChart } from "./wallet-history-chart";
import { WalletCashForm } from "./wallet-cash-form";
import { useState } from "react";
import { bdt } from "@/lib/wallet-api";
import { useWalletData } from "./use-wallet-data";
import { ProfileShell, card, input } from "../profile/profile-shell";
function WalletContent({
  historyOnly,
  userId,
}: {
  historyOnly: boolean;
  userId: string;
}) {
  const { wallet, rows, error, loaded, refresh } = useWalletData();
  const [type, setType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reference, setReference] = useState("");
  const [range, setRange] = useState("1W");
  const filtered = rows.filter(
    (r) =>
      (!type || r.type === type) &&
      (!from || r.createdAt.slice(0, 10) >= from) &&
      (!to || r.createdAt.slice(0, 10) <= to) &&
      (!reference ||
        r.referenceId.toLowerCase().includes(reference.toLowerCase()) ||
        r.id.includes(reference)),
  );
  return (
    <>
      {error && (
        <section role="alert" className={card}>
          <p className="text-danger">{error}</p>
          <p className="mt-2 text-sm text-muted">
            No balance is estimated. Please retry or contact the simulator
            owner.
          </p>
        </section>
      )}
      {!historyOnly && (
        <>
          <div className="wallet-summary grid gap-4 sm:grid-cols-3">
            {[
              ["Available buying power", wallet?.availableBalance],
              ["Total ledger cash", wallet?.ledgerBalance],
              ["Reserved cash", wallet?.reservedBalance],
            ].map(([label, value]) => (
              <section className={`${card} wallet-summary-card`} key={label}>
                <h2 className="text-xs font-semibold uppercase tracking-[0.13em] text-muted">
                  {label}
                </h2>
                <p className="wallet-balance mt-5 break-words text-2xl font-medium tracking-tight tabular-nums">
                  {value ? bdt(value) : "Unavailable"}
                </p>
                <p className="mt-2 text-xs text-muted">
                  Virtual simulator cash · BDT
                </p>
              </section>
            ))}
          </div>
          <p className="text-xs text-muted">
            {wallet
              ? `Wallet updated ${new Date(wallet.updatedAt).toLocaleString()}.`
              : "Loading requires an owner-provisioned wallet."}{" "}
            Available and reserved amounts are reported directly by the wallet
            ledger.
          </p>
          <WalletHistoryChart
            key={wallet?.updatedAt}
            rows={rows}
            loaded={loaded}
            error={error}
          />
          <div className="wallet-workspace">
            <WalletCashForm userId={userId} refresh={refresh} />
            <section className={`${card} wallet-performance`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold">Realized trading performance</h2>
                <div
                  role="group"
                  aria-label="Performance period"
                  className="wallet-period flex gap-1"
                >
                  {["1W", "1M", "1Y"].map((r) => (
                    <button
                      key={r}
                      aria-pressed={range === r}
                      onClick={() => setRange(r)}
                      className={`rounded-lg border border-border-strong px-3 py-1 text-sm ${range === r ? "bg-primary text-primary-foreground" : "bg-surface"}`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="wallet-empty-mark" aria-hidden="true">
                ↗
              </div>
              <p className="mt-6 text-muted">No closed trades yet.</p>
              <p className="mt-2 text-sm text-muted">
                {range} realized profit and loss will appear after settled
                trades, fees and cost basis are integrated. Current market
                changes are not realized profit.
              </p>
            </section>
          </div>
        </>
      )}
      <section className={`${card} wallet-activity space-y-5`}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">Cash activity</h2>
          {!historyOnly && (
            <Link className="text-sm text-link" href="/wallet/history">
              Full history →
            </Link>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm">
            Type
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className={`${input} mt-2`}
            >
              <option value="">All types</option>
              {Array.from(new Set(rows.map((r) => r.type))).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            From (UTC)
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={`${input} mt-2`}
            />
          </label>
          <label className="text-sm">
            To (UTC)
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className={`${input} mt-2`}
            />
          </label>
          <label className="text-sm">
            Reference
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className={`${input} mt-2`}
              placeholder="UUID reference or ledger ID"
            />
          </label>
        </div>
        <p role="status" className="text-sm text-muted">
          {error
            ? "Activity unavailable"
            : !loaded
              ? "Loading activity…"
              : `${filtered.length} matching transactions (latest 500 maximum)`}
        </p>
        {loaded && !filtered.length && (
          <p className="py-5 text-muted">
            No cash transactions match these filters.
          </p>
        )}
        <div className="space-y-3">
          {filtered.slice(0, historyOnly ? 500 : 5).map((r) => (
            <details key={r.id} className="rounded-xl border border-border p-4">
              <summary className="cursor-pointer">
                <span className="font-medium">
                  {r.type.replaceAll("_", " ")}
                </span>
                <span className="ml-3 tabular-nums">{bdt(r.amount)}</span>
                <span className="ml-3 text-sm text-muted">
                  {new Date(r.createdAt).toLocaleDateString()}
                </span>
              </summary>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted">Reference</dt>
                  <dd className="break-all">{r.referenceId}</dd>
                </div>
                <div>
                  <dt className="text-muted">Ledger entry ID</dt>
                  <dd className="break-all">{r.id}</dd>
                </div>
                <div>
                  <dt className="text-muted">Balance after</dt>
                  <dd>{bdt(r.balanceAfter)}</dd>
                </div>
                <div>
                  <dt className="text-muted">Timestamp</dt>
                  <dd>{new Date(r.createdAt).toLocaleString()}</dd>
                </div>
                <div>
                  <dt className="text-muted">Note</dt>
                  <dd>{r.note || "No note"}</dd>
                </div>
              </dl>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
export function WalletView({ historyOnly = false }: { historyOnly?: boolean }) {
  return (
    <ProfileShell
      title={historyOnly ? "Cash history" : "Virtual wallet"}
      description="Your simulator cash: balances, deposits, withdrawals and history."
    >
      {(user) => (
        <WalletAccessBoundary>
          <WalletContent historyOnly={historyOnly} userId={user.id} />
        </WalletAccessBoundary>
      )}
    </ProfileShell>
  );
}
