"use client";

// Feature 7: Admin – DSE Market Data Synchronization · Owner: Nehal · Sprint 3
// API calls: lib/admin-sync-api.ts · UML MarketSync + SyncSchedule. Admins only.
// Shows: last successful sync, "Sync now" (choose what to bring in, optionally add
// companies), the automatic schedule, and the log of recent runs with their problems.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, api, token } from "@/lib/api";
import {
  adminSyncApi,
  SYNC_PARTS,
  type MarketSync,
  type SyncPart,
  type SyncSchedule,
  type SyncStatus,
} from "@/lib/admin-sync-api";
import { SiteHeader } from "../../components/site-header";

const card = "rounded-xl border border-border bg-surface p-5 sm:p-6";
const button =
  "inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60";
const input =
  "w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20";

const PARTS: Record<SyncPart, { label: string; detail: string }> = {
  market: {
    label: "Prices and indices",
    detail:
      "A year of daily prices for every company, and DSEX / DS30 / DSES for the last month.",
  },
  companies: {
    label: "Company data",
    detail:
      "Name, sector, category, EPS, NAV, dividend, shares, ISIN and marginability.",
  },
  announcements: {
    label: "Announcements",
    detail: "Each company's latest disclosures filed with DSE.",
  },
  news: {
    label: "News",
    detail:
      "The latest market news from the news API, stored for the News page.",
  },
};

type Access = "checking" | "ok" | "not-admin" | "needs-mfa";

export function SyncView() {
  const router = useRouter();
  const [access, setAccess] = useState<Access>("checking");
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Admins with a verified authenticator only (the backend checks this too).
  useEffect(() => {
    if (!token.get()) {
      router.replace("/login");
      return;
    }
    api
      .me()
      .then((me) =>
        setAccess(
          me.role !== "admin"
            ? "not-admin"
            : me.aal !== "aal2"
              ? "needs-mfa"
              : "ok",
        ),
      )
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401) {
          token.clear();
          router.replace("/login");
        } else setError(e instanceof Error ? e.message : "Could not load");
      });
  }, [router]);

  const load = useCallback(
    () =>
      adminSyncApi
        .getStatus()
        .then((s) => {
          setStatus(s);
          setLoadedAt(Date.now());
          setError(null);
        })
        .catch((e: unknown) => {
          if (e instanceof ApiError && e.status === 403) setAccess("needs-mfa");
          else setError(e instanceof Error ? e.message : "Could not load");
        }),
    [],
  );

  useEffect(() => {
    if (access === "ok") void load();
  }, [access, load]);

  // While a sync runs, refresh every 3 seconds until it finishes.
  useEffect(() => {
    if (!status?.running) return;
    const timer = setInterval(() => void load(), 3000);
    return () => clearInterval(timer);
  }, [status?.running, load]);

  return (
    <div className="flex flex-1 flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Market data sync
          </h1>
          <p className="mt-1 text-sm text-muted">
            Bring in prices, indices, company data and announcements from the
            Dhaka Stock Exchange website, and the latest news. Admins only.
          </p>
        </div>

        {error && (
          <p role="alert" className={`${card} text-sm text-danger`}>
            {error}
          </p>
        )}
        {access === "checking" && (
          <p role="status" className="text-sm text-muted">
            Checking your access…
          </p>
        )}
        {access === "not-admin" && (
          <section className={card}>
            <h2 className="text-lg font-semibold">Admins only</h2>
            <p className="mt-1 text-sm text-muted">
              This page is for administrators. Ask the project manager if you
              need access.
            </p>
          </section>
        )}
        {access === "needs-mfa" && (
          <section className={card}>
            <h2 className="text-lg font-semibold">Verify your authenticator</h2>
            <p className="mt-1 text-sm text-muted">
              Admin pages need a session verified with your authenticator app.
              Enter your code on the{" "}
              <Link href="/wallet" className="text-link hover:underline">
                Wallet page
              </Link>{" "}
              (it unlocks admin pages too), then come back. No authenticator
              yet? Set one up under{" "}
              <Link
                href="/profile/security"
                className="text-link hover:underline"
              >
                Security &amp; MFA
              </Link>
              .
            </p>
          </section>
        )}

        {access === "ok" && !status && !error && (
          <p role="status" className="text-sm text-muted">
            Loading sync status…
          </p>
        )}
        {access === "ok" && status && (
          <>
            <Overview status={status} now={loadedAt} />
            <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <SyncNow running={status.running} onStarted={() => void load()} />
              <Schedule
                key={`${status.schedule.enabled}-${status.schedule.times.join()}`}
                schedule={status.schedule}
                onSaved={() => void load()}
              />
            </div>
            <SyncLog runs={status.runs} />
          </>
        )}
      </main>
    </div>
  );
}

function Overview({ status, now }: { status: SyncStatus; now: number }) {
  const running = status.runs.find((r) => r.status === "running");
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat
        label="Last successful sync"
        value={status.lastSuccessAt ? ago(status.lastSuccessAt, now) : "Never"}
        hint={
          running
            ? `Syncing now · started ${ago(running.startedAt, now)}`
            : status.lastSuccessAt
              ? dateTime(status.lastSuccessAt)
              : undefined
        }
      />
      <Stat
        label="Prices up to"
        value={
          status.latestSessionDate ? day(status.latestSessionDate) : "No prices"
        }
        hint="latest trading day stored"
      />
      <Stat
        label="Companies tracked"
        value={status.companiesTracked.toLocaleString("en-IN")}
        hint="synced on every run"
      />
      <Stat
        label="Automatic sync"
        value={
          status.schedule.enabled
            ? `On · ${status.schedule.times.length}× a day`
            : "Off"
        }
        hint={
          status.nextRunAt
            ? `Next: ${dateTime(status.nextRunAt)}`
            : status.schedule.enabled
              ? "No times set"
              : undefined
        }
      />
    </dl>
  );
}

function SyncNow({
  running,
  onStarted,
}: {
  running: boolean;
  onStarted: () => void;
}) {
  const [parts, setParts] = useState<SyncPart[]>([...SYNC_PARTS]);
  const [add, setAdd] = useState("");
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const toggle = (part: SyncPart) =>
    setParts((p) =>
      p.includes(part) ? p.filter((x) => x !== part) : [...p, part],
    );

  async function start(e: FormEvent) {
    e.preventDefault();
    // The sync adds the codes DSE lists as companies and skips the rest.
    const symbols = [
      ...new Set(
        add
          .split(/[\s,]+/)
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean),
      ),
    ];
    setStarting(true);
    setNotice(null);
    try {
      await adminSyncApi.runNow(parts, symbols);
      setAdd("");
      setNotice({
        ok: true,
        text: "Sync started. This page updates by itself until it finishes.",
      });
      onStarted();
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "The sync didn't start.",
      });
    } finally {
      setStarting(false);
    }
  }

  return (
    <form onSubmit={start} className={`${card} space-y-4`}>
      <div>
        <h2 className="text-lg font-semibold">Sync now</h2>
        <p className="mt-1 text-sm text-muted">
          Choose what to bring in. A full sync of every company takes about a
          minute.
        </p>
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="sr-only">What to sync</legend>
        {SYNC_PARTS.map((part) => (
          <label
            key={part}
            className={`flex cursor-pointer gap-3 rounded-lg border p-3 transition ${
              parts.includes(part)
                ? "border-primary bg-surface-muted"
                : "border-border hover:bg-surface-muted"
            }`}
          >
            <input
              type="checkbox"
              checked={parts.includes(part)}
              onChange={() => toggle(part)}
              className="mt-0.5 h-4 w-4 accent-primary"
            />
            <span>
              <span className="block text-sm font-medium">
                {PARTS[part].label}
              </span>
              <span className="block text-xs text-muted">
                {PARTS[part].detail}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="block text-sm">
        <span className="font-medium">Add companies</span>{" "}
        <span className="text-muted">(optional)</span>
        <input
          value={add}
          onChange={(e) => setAdd(e.target.value)}
          placeholder="e.g. BXPHARMA, AL-HAJTEX"
          className={`${input} mt-1.5`}
        />
        <span className="mt-1 block text-xs text-muted">
          DSE trading codes to add to the app. Each one comes with its company
          data, a year of prices and its announcements. Codes DSE doesn&apos;t
          list as a company (or funds and bonds) are skipped.
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={running || starting || parts.length === 0}
          className={button}
        >
          {running ? "Syncing…" : starting ? "Starting…" : "Sync now"}
        </button>
        {parts.length === 0 && (
          <span className="text-sm text-muted">Choose at least one part.</span>
        )}
      </div>
      {notice && (
        <p
          role={notice.ok ? "status" : "alert"}
          className={`text-sm ${notice.ok ? "text-success" : "text-danger"}`}
        >
          {notice.text}
        </p>
      )}
    </form>
  );
}

function Schedule({
  schedule,
  onSaved,
}: {
  schedule: SyncSchedule;
  onSaved: () => void;
}) {
  const [enabled, setEnabled] = useState(schedule.enabled);
  const [times, setTimes] = useState(schedule.times);
  const [newTime, setNewTime] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const changed =
    enabled !== schedule.enabled || times.join() !== schedule.times.join();

  function addTime() {
    if (!/^\d{2}:\d{2}$/.test(newTime)) return;
    setTimes((t) => [...new Set([...t, newTime])].sort());
    setNewTime("");
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (enabled && times.length === 0) {
      setNotice({ ok: false, text: "Add at least one time first." });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      await adminSyncApi.setSchedule({ enabled, times });
      setNotice({ ok: true, text: "Schedule saved." });
      onSaved();
    } catch (err) {
      setNotice({
        ok: false,
        text: err instanceof Error ? err.message : "Not saved.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className={`${card} space-y-4`}>
      <div>
        <h2 className="text-lg font-semibold">Automatic sync</h2>
        <p className="mt-1 text-sm text-muted">
          Runs a full sync on DSE trading days (Sunday to Thursday) at each time
          below, Dhaka time (GMT+6). The market is open 10:00–14:30.
        </p>
      </div>
      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="h-4 w-4 accent-primary"
        />
        Sync automatically
      </label>
      <div className="text-sm">
        <p className="font-medium">Times</p>
        {times.length === 0 ? (
          <p className="mt-1.5 text-muted">No times yet.</p>
        ) : (
          <ul className="mt-1.5 flex flex-wrap gap-2">
            {times.map((t) => (
              <li
                key={t}
                className="flex items-center gap-1 rounded-full border border-border-strong bg-surface-muted py-0.5 pl-3 pr-1 tabular-nums"
              >
                {t}
                <button
                  type="button"
                  onClick={() => setTimes((all) => all.filter((x) => x !== t))}
                  aria-label={`Remove ${t}`}
                  className="flex h-5 w-5 items-center justify-center rounded-full text-muted transition hover:bg-danger-bg hover:text-danger"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex gap-2">
          <input
            type="time"
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
            aria-label="Time to add"
            className={`${input} max-w-36`}
          />
          <button
            type="button"
            onClick={addTime}
            disabled={!newTime}
            className="rounded-lg border border-border-strong px-3 py-2 text-sm transition hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            Add time
          </button>
        </div>
      </div>
      <button type="submit" disabled={!changed || saving} className={button}>
        {saving ? "Saving…" : "Save schedule"}
      </button>
      {notice && (
        <p
          role={notice.ok ? "status" : "alert"}
          className={`text-sm ${notice.ok ? "text-success" : "text-danger"}`}
        >
          {notice.text}
        </p>
      )}
      <p className="text-xs text-muted">
        The backend checks the schedule every minute while it is running.
      </p>
    </form>
  );
}

function SyncLog({ runs }: { runs: MarketSync[] }) {
  return (
    <section className={card}>
      <h2 className="mb-4 text-lg font-semibold">Sync log</h2>
      {runs.length === 0 ? (
        <p className="text-sm text-muted">No syncs yet.</p>
      ) : (
        <div className="-mx-5 overflow-x-auto sm:-mx-6">
          <table className="w-full min-w-[60rem] text-sm">
            <thead className="bg-surface-muted text-left text-xs text-muted">
              <tr>
                <th className="px-3 py-3 font-medium">Started</th>
                <th className="px-3 py-3 font-medium">By</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 font-medium">Trading day</th>
                <th className="px-3 py-3 text-right font-medium">Prices</th>
                <th className="px-3 py-3 text-right font-medium">Indices</th>
                <th className="px-3 py-3 text-right font-medium">Companies</th>
                <th className="px-3 py-3 text-right font-medium">
                  Announcements
                </th>
                <th className="px-3 py-3 text-right font-medium">News</th>
                <th className="px-3 py-3 text-right font-medium">Took</th>
              </tr>
            </thead>
            {runs.map((run) => (
              <tbody key={run.id} className="border-t border-border">
                <tr>
                  <td className="whitespace-nowrap px-3 py-3">
                    {dateTime(run.startedAt)}
                  </td>
                  <td className="px-3 py-3">
                    {run.trigger === "schedule"
                      ? "Schedule"
                      : (run.startedBy ?? "Admin")}
                    <span className="block text-xs text-muted">
                      {run.parts.map((p) => PARTS[p]?.label ?? p).join(" · ")}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge run={run} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {run.sessionDate ? day(run.sessionDate) : "—"}
                  </td>
                  <Num value={run.quotesUpdated} />
                  <Num value={run.summariesUpdated} />
                  <Num value={run.companiesUpdated} />
                  <Num value={run.announcementsAdded} />
                  <Num value={run.newsAdded} />
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-muted">
                    {run.finishedAt
                      ? duration(run.startedAt, run.finishedAt)
                      : "…"}
                  </td>
                </tr>
                {(run.error || run.warnings.length > 0) && (
                  <tr>
                    <td colSpan={10} className="px-3 pb-3">
                      {run.error && (
                        <p className="text-sm text-danger">{run.error}</p>
                      )}
                      {run.warnings.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-xs text-muted">
                          {run.warnings.map((w, i) => (
                            <li key={i}>⚠ {w}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                )}
              </tbody>
            ))}
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">
        Prices = daily price rows added, changed or removed. Indices = days of
        DSEX / DS30 / DSES added or changed. Announcements and news = new items
        only. Source: dse.com.bd and the news API.
      </p>
    </section>
  );
}

function StatusBadge({ run }: { run: MarketSync }) {
  const style =
    run.status === "success"
      ? "bg-success-bg text-success"
      : run.status === "failed"
        ? "bg-danger-bg text-danger"
        : "bg-surface-muted text-foreground animate-pulse";
  const label =
    run.status === "success"
      ? run.warnings.length
        ? "Done, with warnings"
        : "Done"
      : run.status === "failed"
        ? "Failed"
        : "Running";
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${style}`}
    >
      {label}
    </span>
  );
}

function Num({ value }: { value: number }) {
  return (
    <td
      className={`px-3 py-3 text-right tabular-nums ${value ? "" : "text-muted"}`}
    >
      {value.toLocaleString("en-IN")}
    </td>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-semibold">{value}</dd>
      {hint && <dd className="mt-0.5 text-xs text-muted">{hint}</dd>}
    </div>
  );
}

function dateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function day(date: string) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ago(iso: string, now: number) {
  const minutes = Math.max(
    0,
    Math.round((now - new Date(iso).getTime()) / 60000),
  );
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

function duration(from: string, to: string) {
  const s = Math.max(
    0,
    Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000),
  );
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}
