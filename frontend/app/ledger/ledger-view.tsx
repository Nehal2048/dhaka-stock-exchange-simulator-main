"use client";
import { useRef, useState } from "react";
import { ProfileShell, card, input, button } from "../profile/profile-shell";
import { WalletAccessBoundary } from "../wallet/wallet-access-boundary";
import { bdt } from "../../lib/wallet-api";
import type { LedgerEntry, LedgerFilter } from "../../lib/ledger-api";
import { useLedger, useLedgerRecord } from "./use-ledger";
import "./ledger.css";

const labels: Record<string, string> = {
  initial_capital: "Initial capital",
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  buy: "BUY",
  sell: "SELL",
  other: "Other",
};
const label = (entry: LedgerEntry) =>
  entry.category === "other"
    ? "Other · " + entry.type
    : (labels[entry.type] ?? entry.type);
const settlementLabel = (entry: LedgerEntry) =>
  entry.kind === "cash" && !["buy", "sell"].includes(entry.type)
    ? "No trade association"
    : entry.settlement.status;
const cash = (value: string | null) =>
  value === null
    ? "—"
    : (value.startsWith("-") || /^0(?:\.0+)?$/.test(value) ? "" : "+") +
      bdt(value);
const shares = (value: string | null) =>
  value === null ? "—" : (value.startsWith("-") ? "" : "+") + value;
const tone = (value: string | null) =>
  value === null
    ? "text-muted"
    : value.startsWith("-")
      ? "text-danger"
      : "text-success";
const timestamp = (value: string) => {
  const parts = /^(.*?)(\.\d+)?(Z|[+-]\d{2}:\d{2})$/i.exec(value);
  if (!parts) return value;
  const second = new Date(parts[1] + parts[3]);
  return (
    second.toISOString().slice(0, 19).replace("T", " ") +
    (parts[2] ?? "") +
    " UTC"
  );
};
export function LedgerView() {
  return (
    <div className="ledger-page">
      <ProfileShell
        title="Ledger"
        description="A clear record of your cash and share movements."
      >
        {() => (
          <WalletAccessBoundary>
            <LedgerContent />
          </WalletAccessBoundary>
        )}
      </ProfileShell>
    </div>
  );
}
function LedgerContent() {
  const [filter, setFilter] = useState<LedgerFilter>({
    kind: "all",
    limit: 25,
    period: "1M",
  });
  const [selected, setSelected] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  function select(event: React.MouseEvent<HTMLButtonElement>, id: string) {
    opener.current = event.currentTarget;
    setSelected(id);
  }
  const { data, error, retry } = useLedger(filter);
  const detail = useLedgerRecord(selected);
  const entry = detail.data?.entry;
  const [previous, setPrevious] = useState<(string | undefined)[]>([]);
  const [period, setPeriod] =
    useState<import("../../lib/ledger-api").Period>("1M");
  const [customDates, setCustomDates] = useState({ from: "", to: "" });
  function customDate(key: "from" | "to", value: string) {
    setCustomDates({
      ...customDates,
      ...(period !== "custom"
        ? {
            from: data?.effective.from?.slice(0, 10) ?? "",
            to: data?.effective.until.slice(0, 10) ?? "",
          }
        : {}),
      [key]: value,
    });
    setPeriod("custom");
  }
  function changeFilter(next: LedgerFilter) {
    setFilter(next);
    setPrevious([]);
    setSelected(null);
  }

  function apply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setSelected(null);
    changeFilter({
      kind: values.get("kind") as LedgerFilter["kind"],
      type: String(values.get("type") || ""),
      symbol: String(values.get("symbol") || "")
        .trim()
        .toUpperCase(),
      reference: String(values.get("reference") || "").trim(),
      from: period === "custom" ? String(values.get("from") || "") : "",
      to: period === "custom" ? String(values.get("to") || "") : "",
      limit: Number(values.get("limit")),
      period,
    });
  }
  return (
    <div className="space-y-5">
      <section className={card}>
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">
              Account activity
            </p>
            <h2 className="mt-2 text-2xl font-semibold">
              Every movement, clearly recorded.
            </h2>
          </div>
          <span className="rounded-full border border-border-strong px-3 py-1 text-xs text-muted">
            Read-only history · BDT
          </span>
        </div>
        <fieldset
          aria-label="History period"
          className="mt-5 flex flex-wrap gap-2"
        >
          <legend className="sr-only">History period</legend>
          {(["1D", "1W", "1M", "1Y", "all", "custom"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              className={
                "rounded-lg border border-border-strong px-3 py-2 text-sm " +
                (period === value
                  ? "bg-primary text-primary-foreground"
                  : "bg-surface")
              }
              onClick={() => {
                setPeriod(value);
                if (value !== "custom") {
                  const { from, to, cursor, ...rest } = filter;
                  void from;
                  void to;
                  void cursor;
                  changeFilter({ ...rest, period: value });
                }
              }}
            >
              {value === "all"
                ? "All Time"
                : value === "custom"
                  ? "Custom"
                  : value}
            </button>
          ))}
        </fieldset>
        <form
          onSubmit={apply}
          className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4"
        >
          <label className="text-sm">
            Movement
            <select
              name="kind"
              value={filter.kind ?? "all"}
              onChange={(event) =>
                changeFilter({
                  ...filter,
                  kind: event.target.value as LedgerFilter["kind"],
                  cursor: undefined,
                })
              }
              className={input + " mt-1 w-full"}
            >
              <option value="all">All movements</option>
              <option value="cash">Cash</option>
              <option value="shares">Shares</option>
            </select>
          </label>
          <label className="text-sm">
            Event
            <select
              name="type"
              className={input + " mt-1 w-full"}
              defaultValue=""
            >
              <option value="">All events</option>
              {Object.entries(labels).map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Company symbol
            <input
              name="symbol"
              placeholder="e.g. GP"
              maxLength={15}
              pattern="[A-Za-z0-9]{1,15}"
              className={input + " mt-1 w-full"}
            />
          </label>
          <label className="text-sm">
            Rows per page
            <select
              name="limit"
              defaultValue="25"
              className={input + " mt-1 w-full"}
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            From (UTC)
            <input
              name="from"
              type="date"
              value={
                period === "custom"
                  ? customDates.from
                  : (data?.effective.from?.slice(0, 10) ?? "")
              }
              onChange={(event) => customDate("from", event.target.value)}
              className={input + " mt-1 w-full"}
            />
          </label>
          <label className="text-sm">
            To (UTC, inclusive)
            <input
              name="to"
              type="date"
              value={
                period === "custom"
                  ? customDates.to
                  : (data?.effective.until.slice(0, 10) ?? "")
              }
              onChange={(event) => customDate("to", event.target.value)}
              className={input + " mt-1 w-full"}
            />
          </label>
          <label className="col-span-2 text-sm">
            Reference
            <input
              name="reference"
              placeholder="cash:14, shares:1 or cash UUID"
              className={input + " mt-1 w-full"}
            />
          </label>
          <div className="col-span-2 flex items-end gap-3">
            <button className={button}>Apply filters</button>
            <button
              type="reset"
              className="rounded-lg border border-border-strong px-4 py-2 text-sm"
              onClick={() => {
                setCustomDates({ from: "", to: "" });
                setPeriod("1M");
                changeFilter({ kind: "all", limit: 25, period: "1M" });
                setSelected(null);
              }}
            >
              Reset
            </button>
          </div>
        </form>
        <p className="mt-3 text-xs text-muted">
          Company filters include share records and verified cash settlements.
          Periods use UTC calendar arithmetic.
        </p>
      </section>
      <aside
        className="rounded-xl border border-border-strong bg-surface-muted p-4 text-sm text-muted"
        aria-label="History coverage"
      >
        <strong className="text-foreground">
          Complete recorded history, one page at a time.
        </strong>{" "}
        {data ? (
          <>
            <span>
              {data.effective.period === "all"
                ? "All Time"
                : data.effective.period}{" "}
              ·{" "}
              {data.effective.from
                ? timestamp(data.effective.from)
                : "Account beginning"}{" "}
              → {timestamp(data.effective.until)} (end exclusive).
            </span>
            <p className="mt-2 text-xs">
              Active filters: {filter.kind ?? "all"} movements
              {filter.type ? " · " + filter.type : ""}
              {filter.symbol ? " · " + filter.symbol : ""}
              {filter.reference ? " · " + filter.reference : ""}. Counts are
              unavailable. New activity appears after refresh. Late-arriving or
              edited records may affect this view.
            </p>
          </>
        ) : (
          "Default: one calendar month. All Time retrieves bounded pages without a lifetime row limit."
        )}
      </aside>
      {error ? (
        <section role="alert" className={card}>
          <p className="text-danger">{error}</p>
          <button className={button + " mt-4"} onClick={retry}>
            Retry ledger
          </button>
        </section>
      ) : !data ? (
        <p role="status" className={card}>
          Loading recorded movements…
        </p>
      ) : (
        <section className={card} aria-label="Recorded movements">
          <div className="mb-5 flex flex-wrap justify-between gap-2">
            <h2 className="font-semibold">Recorded movements</h2>
            <p className="text-sm text-muted">
              {data.entries.length} records on this page · Lifetime total
              unavailable
            </p>
          </div>
          {data.entries.length === 0 ? (
            <p role="status" className="py-10 text-center text-muted">
              No recorded movements match these filters.
            </p>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">
                    Cash and share movements, newest first. Select a record for
                    details.
                  </caption>
                  <thead className="border-b border-border text-xs text-muted">
                    <tr>
                      {[
                        "Date / time (UTC)",
                        "Event",
                        "Company",
                        "Cash movement",
                        "Share movement",
                        "Recorded fee",
                        "Details",
                      ].map((text) => (
                        <th scope="col" key={text} className="px-2 py-3">
                          {text}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.entries.map((row) => (
                      <tr
                        key={row.id}
                        className="border-b border-border hover:bg-surface-muted"
                      >
                        <td className="px-2 py-4 whitespace-nowrap font-mono text-xs">
                          {timestamp(row.date)}
                        </td>
                        <td className="px-2 py-4">
                          <span className="font-semibold">{label(row)}</span>
                          <p className="text-xs text-muted">
                            {row.kind === "cash"
                              ? "Cash record"
                              : "Executed trade"}{" "}
                            · {settlementLabel(row)}
                          </p>
                        </td>
                        <td className="px-2 py-4">{row.symbol ?? "—"}</td>
                        <td
                          className={
                            "px-2 py-4 whitespace-nowrap tabular-nums " +
                            tone(row.amount)
                          }
                        >
                          {cash(row.amount)}
                        </td>
                        <td
                          className={
                            "px-2 py-4 tabular-nums " + tone(row.quantity)
                          }
                        >
                          {shares(row.quantity)}
                        </td>
                        <td className="px-2 py-4 whitespace-nowrap">
                          {row.fee === null ? "—" : bdt(row.fee)}
                        </td>
                        <td className="px-2 py-4">
                          <button
                            aria-label={"View " + row.id}
                            onClick={(event) => select(event, row.id)}
                            className="rounded border border-border-strong px-3 py-2 text-link"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="space-y-3 md:hidden">
                {data.entries.map((row) => (
                  <li key={row.id}>
                    <button
                      onClick={(event) => select(event, row.id)}
                      aria-label={"View " + row.id}
                      className="w-full rounded-xl border border-border bg-surface-muted p-4 text-left"
                    >
                      <span className="flex justify-between gap-2">
                        <strong>{label(row)}</strong>
                        <span className="text-sm text-muted">
                          {row.symbol ?? "Cash"}
                        </span>
                      </span>
                      <span className="mt-2 block font-mono text-xs text-muted break-all">
                        {timestamp(row.date)}
                      </span>
                      <span
                        className={
                          "mt-3 block font-semibold " +
                          tone(row.amount ?? row.quantity)
                        }
                      >
                        {row.kind === "cash"
                          ? cash(row.amount)
                          : shares(row.quantity) + " shares"}
                      </span>
                      <span className="mt-2 block text-xs text-muted">
                        {row.fee === null
                          ? "Recorded cash movement"
                          : "Recorded fee: " + bdt(row.fee)}{" "}
                        · {settlementLabel(row)} · View details →
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <nav
            aria-label="Ledger pagination"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4"
          >
            <p className="text-xs text-muted">
              Page {previous.length + 1} · {data.entries.length} records
            </p>
            <div className="flex gap-2">
              <button
                className="rounded-lg border border-border-strong px-4 py-2 text-sm disabled:opacity-40"
                disabled={!previous.length}
                onClick={() => {
                  setSelected(null);
                  setFilter({ ...filter, cursor: previous.at(-1) });
                  setPrevious(previous.slice(0, -1));
                }}
              >
                Previous
              </button>
              <button
                className="rounded-lg border border-border-strong px-4 py-2 text-sm disabled:opacity-40"
                disabled={!data.pagination.hasMore}
                onClick={() => {
                  setSelected(null);
                  setPrevious([...previous, data.pagination.pageCursor]);
                  setFilter({
                    ...filter,
                    cursor: data.pagination.nextCursor ?? undefined,
                  });
                }}
              >
                Next
              </button>
            </div>
          </nav>
        </section>
      )}
      {selected && !entry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record details"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setSelected(null);
              opener.current?.focus();
            }
            if (event.key === "Tab") {
              const buttons = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>(
                  "button",
                ),
              );
              if (event.shiftKey && document.activeElement === buttons[0]) {
                event.preventDefault();
                buttons.at(-1)?.focus();
              } else if (
                !event.shiftKey &&
                document.activeElement === buttons.at(-1)
              ) {
                event.preventDefault();
                buttons[0]?.focus();
              }
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <section className={card}>
            <button
              autoFocus
              onClick={() => {
                setSelected(null);
                opener.current?.focus();
              }}
              className={button}
            >
              Close details
            </button>
            <p role={detail.error ? "alert" : "status"} className="mt-4">
              {detail.error || "Loading record details…"}
            </p>
            {detail.error && (
              <button onClick={detail.retry} className={button + " mt-4"}>
                Retry details
              </button>
            )}
          </section>
        </div>
      )}
      {entry && (
        <RecordDetails
          entry={entry}
          related={detail.data?.relatedEntry ?? null}
          navigate={(id) => setSelected(id)}
          close={() => {
            setSelected(null);
            opener.current?.focus();
          }}
        />
      )}
    </div>
  );
}
function RecordDetails({
  entry,
  related,
  navigate,
  close,
}: {
  entry: LedgerEntry;
  related: LedgerEntry | null;
  navigate: (id: string) => void;
  close: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3"
      onClick={close}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="ledger-details-title"
        className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border-strong bg-surface p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === "Escape") close();
          if (event.key === "Tab") {
            const buttons = Array.from(
              event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
            );
            const first = buttons[0],
              last = buttons.at(-1);
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted">
              Recorded transaction
            </p>
            <h2
              id="ledger-details-title"
              className="mt-2 text-2xl font-semibold"
            >
              {label(entry)}
            </h2>
          </div>
          <button
            autoFocus
            onClick={close}
            className="rounded-lg border border-border-strong px-3 py-2"
            aria-label="Close record details"
          >
            Close
          </button>
        </div>
        {related && (
          <div className="mt-5 rounded-xl border border-border-strong bg-surface-muted p-4 text-sm">
            <p className="font-semibold">Verified settlement association</p>
            <button
              className={button + " mt-3"}
              onClick={() => navigate(related.id)}
            >
              View related{" "}
              {related.kind === "cash" ? "cash settlement" : "trade"} ·{" "}
              {related.id}
            </button>
          </div>
        )}
        <dl className="mt-6 divide-y divide-border text-sm">
          {[
            ["Record ID", entry.id],
            [
              "Source",
              entry.kind === "cash" ? "Wallet cash record" : "Executed trade",
            ],
            ["Source reference", entry.reference],
            ["Exact timestamp", timestamp(entry.date)],
            ["Company", entry.symbol ?? "Unavailable"],
            ["Cash movement", cash(entry.amount)],
            ["Share movement", shares(entry.quantity)],
            [
              "Recorded commission",
              entry.fee === null ? "Unavailable" : bdt(entry.fee),
            ],
            [
              "Execution price",
              entry.price === null ? "Unavailable" : bdt(entry.price),
            ],
            [
              "Recorded trade total",
              entry.total === null ? "Unavailable" : bdt(entry.total),
            ],
            [
              "Realized P/L",
              entry.realizedPnl === null
                ? "Unavailable"
                : bdt(entry.realizedPnl),
            ],
            [
              "Cash balance after",
              entry.balanceAfter === null
                ? "Unavailable"
                : bdt(entry.balanceAfter),
            ],
            ["Settlement status", settlementLabel(entry)],
            ["Related trade ID", entry.settlement.tradeId ?? "Unavailable"],
            [
              "Cash transaction ID",
              entry.settlement.cashTransactionId ?? "Unavailable",
            ],
            [
              "Cash reference",
              entry.settlement.cashReferenceId ?? "Unavailable",
            ],
            ["Note", entry.note ?? "—"],
          ].map(([key, value]) => (
            <div
              key={key}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3 py-3"
            >
              <dt className="text-muted">{key}</dt>
              <dd className="break-all text-right font-medium tabular-nums">
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-muted">
          Cash and shares are separate movement records. Recorded commission is
          informational and is not an additional cash debit.
        </p>
      </section>
    </div>
  );
}
