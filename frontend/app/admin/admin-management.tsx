"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { adminApi, type AccountStatus, type AdminUser, type ModerationAction, type SimulatorSettings } from "@/lib/admin-api";
import { captureSession, sessionIsCurrent } from "@/lib/session-lifecycle";
import { actionLabels, button, card, dateTime, errorMessage, input, money,
  Pagination, Pending, primary, type SectionProps, useResource } from "./admin-ui";

type Props = SectionProps & { saved: (message: string) => void };
const statusLabels: Record<AccountStatus, string> = { active: "Active", banned: "Banned", timedOut: "Timed out" };

function Status({ user }: { user: AdminUser }) {
  return <div className="flex flex-wrap gap-2 text-xs">
    <span className={"rounded-full px-2 py-1 " + (user.accountStatus === "active"
      ? "bg-surface-muted text-foreground" : "bg-danger-bg text-danger")}>{statusLabels[user.accountStatus]}</span>
    {user.commentsRestricted && <span className="rounded-full bg-surface-muted px-2 py-1">Comments restricted</span>}
  </div>;
}

export function Users({ changed, onError, saved }: Props) {
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<AccountStatus | "">("");
  const [limit, setLimit] = useState(25);
  const [pages, setPages] = useState<string[]>([]);
  const [selected, setSelected] = useState<string>();
  const cursor = pages.at(-1);
  const load = useCallback(() => adminApi.users({ q: query, status: status || undefined, cursor, limit }),
    [query, status, cursor, limit]);
  const result = useResource(load, changed, onError);
  return <section className="space-y-4" aria-label="User management">
    <form className={card + " grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] sm:items-end"}
      onSubmit={event => { event.preventDefault(); setQuery(draft.trim()); setPages([]); }}>
      <label className="space-y-1 text-sm">Search users
        <input className={input} value={draft} maxLength={100} placeholder="Name or email"
          onChange={event => setDraft(event.target.value)} />
      </label>
      <button type="submit" className={button}>Search</button>
      <label className="space-y-1 text-sm">Account status
        <select className={input} value={status} onChange={event => {
          setStatus(event.target.value as AccountStatus | "");
          setPages([]);
        }}>
          <option value="">All statuses</option>
          {Object.entries(statusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      <label className="space-y-1 text-sm">Rows per page
        <select className={input} value={limit} onChange={event => { setLimit(Number(event.target.value)); setPages([]); }}>
          {[25, 50, 100].map(size => <option key={size}>{size}</option>)}
        </select>
      </label>
    </form>
    {result.data ? <div className={card}>
      {result.data.items.length === 0 ? <p className="text-sm text-muted">No accounts match these filters.</p> :
        <ul className="divide-y divide-border">
          {result.data.items.map(user => <li key={user.id}
            className="grid min-w-0 gap-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold">{user.name}</p>
              {user.email && <p className="break-all text-xs text-muted">{user.email}</p>}
            </div>
            <Status user={user} />
            <button type="button" className={button + " justify-self-start"} onClick={() => setSelected(user.id)}
              aria-label={"Details for " + user.name}>Details</button>
          </li>)}
        </ul>}
    </div> : <Pending {...result} />}
    <Pagination previous={pages.length ? () => setPages(pages.slice(0, -1)) : undefined}
      next={result.data?.nextCursor ? () => setPages([...pages, result.data!.nextCursor!]) : undefined} />
    {selected && <Account key={selected} id={selected} changed={changed} onError={onError} saved={saved}
      close={() => setSelected(undefined)} />}
  </section>;
}

function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { element?.close(); };
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}
    className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-xl border border-border bg-surface p-4 text-foreground shadow-lg backdrop:bg-black/50 sm:p-6">
    <h2 className="mb-4 break-words text-lg font-semibold">{title}</h2>
    {children}
  </dialog>;
}

function Account({ id, close, changed, onError, saved }: Props & { id: string; close: () => void }) {
  const load = useCallback(() => adminApi.user(id), [id]);
  const result = useResource(load, changed, onError);
  const [action, setAction] = useState<ModerationAction>();
  const user = result.data;
  const options: ModerationAction[] = user?.accountStatus === "banned" ? ["unban", "restore_account"]
    : user?.accountStatus === "timedOut" ? ["ban", "timeout", "remove_timeout", "restore_account"]
      : ["ban", "timeout"];
  const commentAction: ModerationAction = user?.commentsRestricted ? "restore_comments" : "restrict_comments";
  if (user && action) return <Moderation user={user} action={action} close={() => setAction(undefined)}
    onError={onError} saved={() => { setAction(undefined); saved("Moderation updated."); }} />;

  return <Dialog title={user?.name ?? "Account details"} close={close}>
    {user ? <div className="space-y-4">
      <Status user={user} />
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
        {[
          ["User ID", user.id], ["Email", user.email ?? "Unavailable"], ["Role", user.role],
          ["Registered", dateTime(user.createdAt)], ["Last sign-in", dateTime(user.lastSignInAt)],
          ["Wallet cash", money(user.cashBalance)],
          ...(user.accountStatus === "timedOut" ? [["Timeout ends", dateTime(user.timeoutUntil)]] : []),
          ...(user.commentsRestricted ? [["Comments restricted since", dateTime(user.commentsRestrictedAt)]] : []),
        ].map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="text-muted">{label}</dt><dd className="break-words">{value}</dd>
        </div>)}
      </dl>
      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        {[...options, commentAction].map(value => <button key={value} type="button" className={button}
          onClick={() => setAction(value)}>{actionLabels[value]}</button>)}
      </div>
    </div> : <Pending {...result} />}
    <button type="button" className={button + " mt-4"} onClick={close}>Close</button>
  </Dialog>;
}

const timeoutOptions = [
  [15, "15 minutes"], [60, "1 hour"], [360, "6 hours"], [1440, "24 hours"],
  [4320, "3 days"], [10080, "7 days"], [43200, "30 days"],
] as const;
const descriptions: Record<ModerationAction, string> = {
  ban: "Blocks protected application access until an administrator restores the account.",
  unban: "Removes the permanent account ban.",
  timeout: "Blocks protected application access until the chosen expiration.",
  remove_timeout: "Ends the active timeout early. A permanent ban cannot be removed by this action.",
  restore_account: "Restores protected application access without changing comment restrictions.",
  restrict_comments: "Blocks posting and editing comments. Other application access is unchanged.",
  restore_comments: "Restores posting and editing comments without changing account restrictions.",
};

function Moderation({ user, action, close, saved, onError }: {
  user: AdminUser; action: ModerationAction; close: () => void; saved: () => void; onError: Props["onError"];
}) {
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState("15");
  const [localDate, setLocalDate] = useState("");
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const requestId = useRef<string>(undefined);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    if (!reason.trim()) { setFailure("Enter a moderation reason."); return; }
    let expiresAt: string | undefined;
    if (action === "timeout") {
      const expiry = duration === "custom" ? new Date(localDate) : new Date(Date.now() + Number(duration) * 60000);
      if (!(expiry.getTime() > Date.now())) { setFailure("Choose an expiration in the future."); return; }
      expiresAt = expiry.toISOString();
    }
    locked.current = true;
    requestId.current ??= crypto.randomUUID();
    setPending(true);
    setFailure("");
    const session = captureSession();
    try {
      await adminApi.moderate(user.id, { action, reason: reason.trim(), expiresAt, requestId: requestId.current ?? crypto.randomUUID() });
      if (sessionIsCurrent(session)) saved();
    } catch (error) {
      if (!sessionIsCurrent(session)) return;
      setFailure(errorMessage(error));
      onError(error);
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  return <Dialog title={actionLabels[action]} close={() => { if (!locked.current) close(); }}>
    <p className="mb-2 break-words font-medium">{user.name}</p>
    <p className="mb-4 text-sm text-muted">{descriptions[action]}</p>
    <form onSubmit={submit} className="space-y-3">
      {action === "timeout" && <>
        <label className="block space-y-1 text-sm">Timeout duration
          <select className={input} value={duration} onChange={event => setDuration(event.target.value)}>
            {timeoutOptions.map(([minutes, label]) => <option value={minutes} key={minutes}>{label}</option>)}
            <option value="custom">Custom expiration</option>
          </select>
        </label>
        {duration === "custom" && <label className="block space-y-1 text-sm">Expiration in your local time
          <input className={input} type="datetime-local" required value={localDate} onChange={event => setLocalDate(event.target.value)} />
        </label>}
      </>}
      <label className="block space-y-1 text-sm">Moderation reason
        <textarea className={input} rows={3} required maxLength={500} value={reason}
          onChange={event => setReason(event.target.value)} />
      </label>
      {failure && <p role="alert" className="text-sm text-danger">{failure}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={button} disabled={pending} onClick={close}>Cancel</button>
        <button className={primary} disabled={pending}>{pending ? "Saving..." : "Confirm action"}</button>
      </div>
    </form>
  </Dialog>;
}

export function Settings({ changed, onError, saved }: Props) {
  const result = useResource(adminApi.settings, changed, onError);
  if (!result.data) return <Pending {...result} />;
  return <SettingsForm key={changed} settings={result.data} onError={onError} saved={saved} />;
}

function SettingsForm({ settings, onError, saved }: Pick<Props, "onError" | "saved"> & { settings: SimulatorSettings }) {
  const [amount, setAmount] = useState(settings.startingCapital?.toFixed(2) ?? "");
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState<number>();
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const requestId = useRef<string>(undefined);

  function review(event: FormEvent) {
    event.preventDefault();
    const value = Number(amount);
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount) || value < 1000 || value > 100000000) {
      setFailure("Enter BDT 1,000 to 100,000,000 with up to two decimal places."); return;
    }
    setFailure("");
    requestId.current = crypto.randomUUID();
    setConfirm(value);
  }

  async function save() {
    if (locked.current || confirm === undefined) return;
    locked.current = true;
    setFailure("");
    setPending(true);
    const session = captureSession();
    try {
      await adminApi.updateSettings({ startingCapital: confirm, reason: reason.trim() || undefined, requestId: requestId.current ?? crypto.randomUUID() });
      if (sessionIsCurrent(session)) { setConfirm(undefined); saved("Starting capital updated."); }
    } catch (error) {
      if (!sessionIsCurrent(session)) return;
      setFailure(errorMessage(error));
      onError(error);
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  return <section className={card + " max-w-2xl space-y-4"} aria-label="Starting capital settings">
    <h2 className="font-semibold">Effective starting capital</h2>
    <p className="text-lg font-semibold">{money(settings.startingCapital)}</p>
    <p className="text-sm text-muted">Changes apply only to newly registered accounts. Existing wallet balances and transaction histories stay the same.</p>
    {!settings.configurable ? <p className="text-sm">Starting capital configuration is disabled.</p> :
      <form onSubmit={review} className="space-y-3">
        <label className="block space-y-1 text-sm">New amount (BDT)
          <input className={input} inputMode="decimal" required value={amount} onChange={event => setAmount(event.target.value)} />
        </label>
        <label className="block space-y-1 text-sm">Reason (optional)
          <textarea className={input} rows={2} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} />
        </label>
        {failure && confirm === undefined && <p role="alert" className="text-sm text-danger">{failure}</p>}
        <button className={primary}>Review change</button>
      </form>}
    {confirm !== undefined && <Dialog title="Confirm starting capital" close={() => { if (!locked.current) setConfirm(undefined); }}>
      <p className="mb-4 text-sm">Set the opening balance for new accounts to {money(confirm)}?</p>
      {failure && <p role="alert" className="mb-3 text-sm text-danger">{failure}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button className={button} disabled={pending} onClick={() => setConfirm(undefined)}>Cancel</button>
        <button className={primary} disabled={pending} onClick={() => void save()}>{pending ? "Saving..." : "Save starting capital"}</button>
      </div>
    </Dialog>}
  </section>;
}
