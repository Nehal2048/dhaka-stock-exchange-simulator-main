"use client";

// Feature 15: Portfolio Import and Account Initialization · Owner: Nehal · Sprint 4
// API calls: lib/portfolio-import-api.ts · UML PortfolioImport *-- ImportedHolding.
// 1. Upload a broker statement (PDF or photo). 2. Review and correct the holdings and cash
// that were read from it. 3. Confirm: the account starts with those holdings and that cash.
import Link from "next/link";
import {
  useEffect,
  useMemo,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import { ApiError } from "@/lib/api";
import {
  MAX_STATEMENT_BYTES,
  STATEMENT_ACCEPT,
  portfolioImportApi,
  type ImportStatus,
  type PortfolioImport,
} from "@/lib/portfolio-import-api";
import { money } from "@/lib/trade-api";
import { ProfileShell, button, card, input } from "../../profile/profile-shell";

type Problem = { message: string; mfa: boolean };

const asProblem = (e: unknown): Problem => ({
  message: e instanceof Error ? e.message : "Something went wrong",
  mfa: e instanceof ApiError && e.message.startsWith("WALLET_MFA_REQUIRED"),
});

export function ImportView() {
  return (
    <ProfileShell
      title="Import portfolio"
      description="Start your simulator account from your real broker statement."
    >
      {() => <ImportContent />}
    </ProfileShell>
  );
}

function ImportContent() {
  const [status, setStatus] = useState<ImportStatus | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    portfolioImportApi
      .status()
      .then(setStatus)
      .catch((e: unknown) => setProblem(asProblem(e)));
  }, []);

  if (problem) return <ProblemCard problem={problem} />;
  if (!status) return <p className="text-sm text-muted">Loading…</p>;

  const current = status.current;
  if (current?.status === "confirmed") return <Done imp={current} />;
  if (current?.status === "review")
    return (
      <Review
        imp={current}
        onChange={(imp) => setStatus({ ...status, current: imp })}
        onCancelled={() => setStatus({ ...status, current: null })}
      />
    );
  if (!status.eligible)
    return (
      <section className={card}>
        <h2 className="text-lg font-semibold">Import isn&apos;t available</h2>
        <p className="mt-1 text-sm text-muted">{status.reason}</p>
        <Link
          href="/portfolio"
          className="mt-3 inline-block text-sm text-link hover:underline"
        >
          Go to your portfolio →
        </Link>
      </section>
    );
  return <Upload onRead={(imp) => setStatus({ ...status, current: imp })} />;
}

// ---- Step 1: upload ------------------------------------------------------------------------

function Upload({ onRead }: { onRead: (imp: PortfolioImport) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  function pick(f: File | undefined) {
    setProblem(null);
    if (!f) return;
    if (!STATEMENT_ACCEPT.split(",").includes(f.type)) {
      setProblem({
        message: "Choose a PDF or a photo (PNG, JPG, WEBP or GIF).",
        mfa: false,
      });
      return;
    }
    if (f.size > MAX_STATEMENT_BYTES) {
      setProblem({
        message: "The file is over 5 MB. Upload a smaller PDF or photo.",
        mfa: false,
      });
      return;
    }
    setFile(f);
  }

  function drop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    pick(e.dataTransfer.files[0]);
  }

  async function read(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setReading(true);
    setProblem(null);
    try {
      onRead(await portfolioImportApi.upload(file));
    } catch (err) {
      setProblem(asProblem(err));
      setReading(false);
    }
  }

  // No file, or it couldn't be read: type the holdings in instead.
  async function byHand() {
    setReading(true);
    setProblem(null);
    try {
      onRead(await portfolioImportApi.startManual());
    } catch (err) {
      setProblem(asProblem(err));
      setReading(false);
    }
  }

  return (
    <form onSubmit={read} className={`${card} space-y-4`}>
      <div>
        <h2 className="text-lg font-semibold">1. Upload your statement</h2>
        <p className="mt-1 text-sm text-muted">
          Download the portfolio statement from your broker (any broker) and
          upload it here, as a PDF or a clear photo. You&apos;ll check
          everything before your account changes.
        </p>
      </div>
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-10 text-center transition ${
          dragging
            ? "border-primary bg-surface-muted"
            : "border-border-strong hover:bg-surface-muted"
        }`}
      >
        <input
          type="file"
          accept={STATEMENT_ACCEPT}
          className="sr-only"
          onChange={(e) => pick(e.target.files?.[0])}
          disabled={reading}
        />
        <span className="font-medium">
          {file ? file.name : "Choose a file or drop it here"}
        </span>
        <span className="text-xs text-muted">
          {file
            ? `${(file.size / 1024 / 1024).toFixed(2)} MB`
            : "PDF, PNG, JPG, WEBP or GIF · up to 5 MB"}
        </span>
      </label>
      {problem && <ProblemText problem={problem} />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={button} disabled={!file || reading}>
          {reading ? "Reading your statement…" : "Read statement"}
        </button>
        <button
          type="button"
          onClick={byHand}
          disabled={reading}
          className="text-sm text-link hover:underline disabled:opacity-60"
        >
          Enter my holdings by hand instead
        </button>
        {reading && (
          <span className="text-sm text-muted" role="status">
            Photos can take up to 30 seconds.
          </span>
        )}
      </div>
      <p className="text-xs text-muted">
        Your statement is read on our server and the file isn&apos;t kept; only
        the numbers you confirm are saved. PDFs downloaded from your broker read
        best; for a photo, shoot the holdings table straight on in good light.
        Importing is for new accounts, before your first trade.
      </p>
    </form>
  );
}

// ---- Step 2: review ------------------------------------------------------------------------

type EditRow = {
  key: number;
  symbol: string;
  quantity: string;
  averageCost: string;
  known: boolean;
  name: string | null;
};

function Review({
  imp,
  onChange,
  onCancelled,
}: {
  imp: PortfolioImport;
  onChange: (imp: PortfolioImport) => void;
  onCancelled: () => void;
}) {
  const [rows, setRows] = useState<EditRow[]>(() =>
    imp.holdings.map((h) => ({
      key: h.id,
      symbol: h.symbol,
      quantity: String(h.quantity),
      averageCost: String(h.averageCost),
      known: h.known,
      name: h.name,
    })),
  );
  const [cash, setCash] = useState(
    imp.cashBalance === null ? "" : String(imp.cashBalance),
  );
  const [busy, setBusy] = useState<"confirm" | "cancel" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  const total = useMemo(
    () =>
      rows.reduce((s, r) => {
        const v = Number(r.quantity) * Number(r.averageCost);
        return s + (Number.isFinite(v) ? v : 0);
      }, 0),
    [rows],
  );
  const update = (
    key: number,
    field: "symbol" | "quantity" | "averageCost",
    value: string,
  ) =>
    setRows((rs) =>
      rs.map((r) =>
        r.key === key
          ? {
              ...r,
              [field]: value,
              ...(field === "symbol" ? { known: false, name: null } : {}),
            }
          : r,
      ),
    );

  async function confirm() {
    const cashBalance = cash.trim() === "" ? null : Number(cash);
    if (
      cashBalance !== null &&
      (!Number.isFinite(cashBalance) || cashBalance < 0)
    ) {
      setProblem({
        message: "Cash must be a number of 0 or more.",
        mfa: false,
      });
      return;
    }
    const sure = window.confirm(
      `Set up your account with ${rows.length} holding${rows.length === 1 ? "" : "s"}` +
        (cashBalance === null
          ? ""
          : ` and cash of BDT ${cashBalance.toFixed(2)}`) +
        "? This can't be undone.",
    );
    if (!sure) return;
    setBusy("confirm");
    setProblem(null);
    try {
      await portfolioImportApi.update(imp.id, {
        cashBalance,
        holdings: rows.map((r) => ({
          symbol: r.symbol.trim().toUpperCase(),
          quantity: Number(r.quantity),
          averageCost: Number(r.averageCost),
        })),
      });
      onChange(await portfolioImportApi.confirm(imp.id));
    } catch (e) {
      setProblem(asProblem(e));
      // Show what was saved, e.g. corrected codes and their "known" state.
      portfolioImportApi
        .get(imp.id)
        .then(onChange)
        .catch(() => {});
    } finally {
      setBusy(null);
    }
  }

  async function cancel() {
    setBusy("cancel");
    try {
      await portfolioImportApi.cancel(imp.id);
      onCancelled();
    } catch (e) {
      setProblem(asProblem(e));
      setBusy(null);
    }
  }

  return (
    <section className={`${card} space-y-4`}>
      <div>
        <h2 className="text-lg font-semibold">2. Check what was read</h2>
        <p className="mt-1 text-sm text-muted">
          From{" "}
          <span className="font-medium text-foreground">{imp.fileName}</span>
          {imp.broker ? ` · ${imp.broker}` : ""}
          {imp.asOf ? ` · as on ${imp.asOf}` : ""}. Correct anything that&apos;s
          wrong, then confirm.
        </p>
      </div>

      {imp.warnings && imp.warnings.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-border bg-surface-muted p-3 text-sm">
          {imp.warnings.map((w, i) => (
            <li key={i}>⚠ {w}</li>
          ))}
        </ul>
      )}

      <div className="-mx-5 overflow-x-auto sm:-mx-6">
        <table className="w-full min-w-[40rem] text-sm">
          <thead className="bg-surface-muted text-left text-xs text-muted">
            <tr>
              <th className="px-3 py-3 font-medium">Trading code</th>
              <th className="px-3 py-3 text-right font-medium">Shares</th>
              <th className="px-3 py-3 text-right font-medium">Average cost</th>
              <th className="px-3 py-3 text-right font-medium">Total cost</th>
              <th className="px-3 py-3">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => {
              const rowTotal = Number(r.quantity) * Number(r.averageCost);
              return (
                <tr key={r.key}>
                  <td className="px-3 py-2">
                    <input
                      value={r.symbol}
                      onChange={(e) => update(r.key, "symbol", e.target.value)}
                      aria-label="Trading code"
                      className={`${input} max-w-40 uppercase`}
                    />
                    <p className="mt-1 max-w-[16rem] truncate text-xs text-muted">
                      {r.known && r.name
                        ? r.name
                        : "Not in the app yet: added from DSE when you confirm"}
                    </p>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      value={r.quantity}
                      onChange={(e) =>
                        update(r.key, "quantity", e.target.value)
                      }
                      inputMode="numeric"
                      aria-label={`${r.symbol} shares`}
                      className={`${input} ml-auto max-w-28 text-right tabular-nums`}
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      value={r.averageCost}
                      onChange={(e) =>
                        update(r.key, "averageCost", e.target.value)
                      }
                      inputMode="decimal"
                      aria-label={`${r.symbol} average cost`}
                      className={`${input} ml-auto max-w-32 text-right tabular-nums`}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">
                    {Number.isFinite(rowTotal) ? money(rowTotal) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        setRows((rs) => rs.filter((x) => x.key !== r.key))
                      }
                      aria-label={`Remove ${r.symbol}`}
                      className="rounded-md px-2 py-1 text-muted transition hover:bg-danger-bg hover:text-danger"
                    >
                      ×
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t border-border-strong font-semibold">
            <tr>
              <td className="px-3 py-3" colSpan={3}>
                Total cost of shares
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {money(total)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <button
        type="button"
        onClick={() =>
          setRows((rs) => [
            ...rs,
            {
              key: Date.now(),
              symbol: "",
              quantity: "",
              averageCost: "",
              known: false,
              name: null,
            },
          ])
        }
        className="text-sm text-link hover:underline"
      >
        + Add a holding
      </button>

      <label className="block max-w-xs text-sm">
        <span className="font-medium">Cash balance (BDT)</span>
        <input
          value={cash}
          onChange={(e) => setCash(e.target.value)}
          inputMode="decimal"
          placeholder="Leave empty to keep your starting cash"
          className={`${input} mt-1.5 tabular-nums`}
        />
        <span className="mt-1 block text-xs text-muted">
          Your wallet will hold exactly this amount.
        </span>
      </label>

      {problem && <ProblemText problem={problem} />}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={confirm}
          disabled={busy !== null}
          className={button}
        >
          {busy === "confirm"
            ? "Setting up your account…"
            : "3. Confirm and set up my account"}
        </button>
        <button
          type="button"
          onClick={cancel}
          disabled={busy !== null}
          className="rounded-lg border border-border-strong px-4 py-2 text-sm transition hover:bg-surface-muted disabled:opacity-60"
        >
          {busy === "cancel" ? "Cancelling…" : "Cancel and upload another"}
        </button>
      </div>
    </section>
  );
}

// ---- Step 3: done --------------------------------------------------------------------------

function Done({ imp }: { imp: PortfolioImport }) {
  const total = imp.holdings.reduce((s, h) => s + h.totalCost, 0);
  return (
    <section className={`${card} space-y-3`}>
      <h2 className="text-lg font-semibold">Your account is set up</h2>
      <p className="text-sm text-muted">
        Imported from{" "}
        <span className="font-medium text-foreground">{imp.fileName}</span>
        {imp.confirmedAt
          ? ` on ${new Date(imp.confirmedAt).toLocaleDateString("en-GB")}`
          : ""}
        : {imp.holdings.length} holding{imp.holdings.length === 1 ? "" : "s"}{" "}
        costing {money(total)}
        {imp.cashBalance === null
          ? ""
          : `, and cash of ${money(imp.cashBalance)}`}
        .
      </p>
      <ul className="flex flex-wrap gap-2 text-xs">
        {imp.holdings.map((h) => (
          <li
            key={h.id}
            className="rounded-full border border-border px-2.5 py-1 tabular-nums"
          >
            {h.symbol} · {h.quantity.toLocaleString("en-IN")}
          </li>
        ))}
      </ul>
      <Link href="/portfolio" className={button}>
        See your portfolio
      </Link>
    </section>
  );
}

// ---- Errors --------------------------------------------------------------------------------

function ProblemCard({ problem }: { problem: Problem }) {
  return (
    <section className={card}>
      <ProblemText problem={problem} />
    </section>
  );
}

function ProblemText({ problem }: { problem: Problem }) {
  return problem.mfa ? (
    <p className="text-sm text-muted">
      Importing changes your wallet, so it needs your authenticator.{" "}
      <Link href="/wallet" className="text-link hover:underline">
        Verify on the wallet page
      </Link>{" "}
      and come back.
    </p>
  ) : (
    <p role="alert" className="text-sm text-danger">
      {problem.message}
    </p>
  );
}
