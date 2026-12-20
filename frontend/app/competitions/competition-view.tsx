"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { competitionApi, type Competition, type CompetitionStatus } from "@/lib/competition-api";
import { ApiError, token } from "@/lib/api";
import { captureSession, sessionIsCurrent } from "@/lib/session-lifecycle";
import { button, card, dateTime, errorMessage, input, money, Pagination, Pending, primary, useResource } from "../admin/admin-ui";

const statuses: Record<CompetitionStatus, string> = {
  upcoming: "Upcoming", active: "Active", completed: "Completed", cancelled: "Cancelled",
};
const labels = { join: "Join competition", leave: "Withdraw registration", start: "Start competition",
  end: "Finalize results", cancel: "Cancel competition" } as const;
type Operation = keyof typeof labels;

export function CompetitionView({ admin = false, onAccessError }: {
  admin?: boolean; onAccessError?: (error: unknown) => void;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<CompetitionStatus | "">("");
  const [offset, setOffset] = useState(0);
  const [selection, setSelection] = useState<string>();
  const [editing, setEditing] = useState<Competition | "new">();
  const [changed, setChanged] = useState(0);
  const [notice, setNotice] = useState("");
  const load = useCallback(() => competitionApi.list(admin, status, offset), [admin, status, offset]);
  const onError = useCallback((error: unknown) => {
    if (onAccessError) onAccessError(error);
    else if (error instanceof ApiError && error.status === 401) {
      token.clear();
      router.replace("/login");
    }
  }, [onAccessError, router]);
  const result = useResource(load, changed, onError);
  function saved(message: string, id?: string) {
    setNotice(message);
    setEditing(undefined);
    if (id) setSelection(id);
    setChanged(n => n + 1);
  }

  return <section className="space-y-4" aria-label="Trading competitions">
    {admin && <h2 className="font-semibold">Trading competitions</h2>}
    <div className="flex flex-wrap items-end gap-3">
      <label className="block space-y-1 text-sm">Competition status
        <select className={input} value={status} onChange={event => {
          setStatus(event.target.value as CompetitionStatus | ""); setOffset(0); setSelection(undefined);
        }}>
          <option value="">All statuses</option>
          {Object.entries(statuses).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      {admin && <button className={primary} onClick={() => setEditing("new")}>Create competition</button>}
    </div>
    <p role="status" className={notice ? "text-sm" : "sr-only"}>{notice}</p>
    {editing && <CompetitionForm key={editing === "new" ? "create" : "edit-" + editing.id}
      existing={editing === "new" ? undefined : editing} close={() => setEditing(undefined)}
      saved={id => {
        if (editing === "new") {
          setStatus("");
          setOffset(0);
        }
        saved("Competition saved.", id);
      }} onError={onError} />}
    {!result.data ? <Pending {...result} /> : <>
      {result.data.items.length === 0 ? <p className={card}>No competitions match this filter.</p> :
        <ul className={card + " divide-y divide-border"}>
          {result.data.items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="break-words font-medium">{item.name}</p>
              <p className="text-sm text-muted">{statuses[item.status]} · {dateTime(item.starts_at)}</p>
            </div>
            <button className={button} aria-label={"Open " + item.name} aria-expanded={selection === item.id}
              onClick={() => { setEditing(undefined); setSelection(current => current === item.id ? undefined : item.id); }}>Details</button>
          </li>)}
        </ul>}
      <Pagination previous={offset > 0 ? () => { setOffset(Math.max(0,offset-25)); setSelection(undefined); } : undefined}
        next={result.data.nextOffset !== null ? () => { setOffset(result.data!.nextOffset!); setSelection(undefined); } : undefined} />
    </>}
    {selection && <CompetitionDetail key={selection} id={selection} admin={admin} changed={changed} onError={onError}
      edit={setEditing} saved={saved} />}
    {!admin && <p className="text-sm text-muted">Competitions use your existing virtual wallet. Winners receive recognition only.</p>}
  </section>;
}

function CompetitionDetail({ id, admin, changed, onError, edit, saved }: {
  id: string; admin: boolean; changed: number; onError: (error: unknown) => void;
  edit: (competition: Competition) => void; saved: (message: string) => void;
}) {
  const load = useCallback(() => competitionApi.detail(admin,id),[admin,id]);
  const result = useResource(load,changed,onError);
  const [operation,setOperation] = useState<Operation>();
  const [reason,setReason] = useState("");
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const locked = useRef(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!admin) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [admin]);
  const detail = result.data;
  if (!detail) return <Pending {...result} />;
  const item = detail.competition;
  const personal = detail.rankings.find(row => row.isMe);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!operation || locked.current || (operation === "cancel" && !reason.trim())) {
      if (operation === "cancel" && !reason.trim()) setError("Enter a cancellation reason.");
      return;
    }
    locked.current=true;
    setPending(true);
    setError("");
    const session=captureSession();
    try {
      await competitionApi.action(admin,id,operation,reason.trim() || undefined);
      if(sessionIsCurrent(session)) { setOperation(undefined); saved("Competition updated."); }
    } catch(failure) {
      if(sessionIsCurrent(session)) { setError(errorMessage(failure)); onError(failure); }
    } finally { locked.current=false; setPending(false); }
  }
  function choose(next: Operation) { setError(""); setReason(""); setOperation(next); }

  return <article className={card + " min-w-0 space-y-4"} aria-label="Competition details">
    <div className="flex flex-wrap justify-between gap-2">
      <h2 className="break-words text-lg font-semibold">{item.name}</h2>
      <span className="rounded bg-surface-muted px-2 py-1 text-sm">{statuses[item.status]}</span>
    </div>
    <p className="whitespace-pre-wrap break-words text-sm">{item.rules}</p>
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      <div><dt className="text-muted">Scheduled start</dt><dd>{dateTime(item.starts_at)}</dd></div>
      <div><dt className="text-muted">Scheduled end</dt><dd>{dateTime(item.ends_at)}</dd></div>
      {item.started_at && <div><dt className="text-muted">Actual start</dt><dd>{dateTime(item.started_at)}</dd></div>}
      {item.finished_at && <div><dt className="text-muted">Actual end</dt><dd>{dateTime(item.finished_at)}</dd></div>}
    </dl>
    {item.status === "active" && <p className="text-sm text-muted">Scoring continues until an administrator finalizes results. The recorded actual end determines the measurement period.</p>}
    {admin ? <div className="flex flex-wrap gap-2">
      {detail.registrationOpen && <button className={button} onClick={() => edit(item)}>Edit competition</button>}
      {item.status === "upcoming" && <button className={button} disabled={now<Date.parse(item.starts_at) ||
        Date.parse(item.ends_at)<=now} onClick={() => choose("start")}>Start competition</button>}
      {item.status === "active" && <button className={button} disabled={Date.parse(item.ends_at)>now}
        onClick={() => choose("end")}>Finalize results</button>}
      {(item.status === "upcoming" || item.status === "active") &&
        <button className={button} onClick={() => choose("cancel")}>Cancel competition</button>}
    </div> : <div className="space-y-2 text-sm">
      <p>{detail.joined ? "You are registered." : detail.eligible ? "You are not registered." : "This account is ineligible."}</p>
      {detail.registrationOpen && detail.joined && <button className={button} onClick={() => choose("leave")}>Withdraw registration</button>}
      {detail.registrationOpen && !detail.joined && detail.eligible && <button className={primary} onClick={() => choose("join")}>Join competition</button>}
      {detail.joined && personal && <p>{personal.rank === null
        ? personal.status === "ineligible" ? "You are currently ineligible for ranking." : "Your return is unavailable."
        : `Your rank is ${personal.rank} with a return of ${personal.returnPct}%.`}</p>}
    </div>}
    {operation && <form onSubmit={submit} className="space-y-3 rounded-lg border border-border-strong p-3"
      aria-label={"Confirm " + labels[operation].toLowerCase()}>
      <h3 className="font-semibold">Confirm {labels[operation].toLowerCase()}</h3>
      {operation === "end" && <p className="text-sm text-muted">This permanently freezes the final rankings using the current valuation.</p>}
      {operation === "cancel" && <label className="block text-sm">Cancellation reason
        <textarea className={input} rows={3} required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
      </label>}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={pending}>{pending ? "Saving..." : "Confirm"}</button>
        <button className={button} type="button" disabled={pending} onClick={() => setOperation(undefined)}>Back</button>
      </div>
    </form>}
    {detail.participants && <section className="space-y-2 border-t border-border pt-3">
      <h3 className="font-semibold">Participants</h3>
      {detail.participants.length === 0 && <p className="text-sm text-muted">No participants registered.</p>}
      <ul className="divide-y divide-border">
        {detail.participants.map(person => <li key={person.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
          <span className="break-words">{person.name} · {person.eligible ? "Eligible" : "Ineligible"}</span>
          {person.baselineAt && <span className="text-muted">Starting equity {money(person.baseline)}</span>}
        </li>)}
      </ul>
    </section>}
    {(item.status === "active" || item.status === "completed") && <section className="space-y-2 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{item.status === "completed" ? "Frozen final results" : "Live rankings"}</h3>
        {item.status === "active" && <button className={button} onClick={result.retry}>Refresh rankings</button>}
      </div>
      <p className="text-sm text-muted">Valued {dateTime(detail.valuedAt)}</p>
      {detail.rankings.filter(row => row.rank !== null).length === 0 && <p className="text-sm">No eligible, scorable results are available.</p>}
      <ol className="divide-y divide-border">
        {detail.rankings.filter(row => row.rank !== null).map((row,index) => <li key={index}
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 py-2 text-sm">
          <span>#{row.rank}</span><span className="break-words">{row.name}{row.isMe && " (you)"}
            {item.status === "completed" && row.rank === 1 && " · Winner"}</span>
          <span className="tabular-nums">{row.returnPct}%</span>
        </li>)}
      </ol>
    </section>}
    {detail.audit && detail.audit.length > 0 && <section className="space-y-2 border-t border-border pt-3">
      <h3 className="font-semibold">Competition activity</h3>
      <ul className="space-y-2 text-sm">{detail.audit.map(event => <li key={event.id}>
        <span className="capitalize">{event.action}</span> · {dateTime(event.occurred_at)}
        {event.reason && <p className="break-words text-muted">{event.reason}</p>}
      </li>)}</ul>
    </section>}
  </article>;
}

function localValue(iso?: string) {
  if (!iso) return "";
  const local = new Date(iso);
  return new Date(local.getTime()-local.getTimezoneOffset()*60000).toISOString().slice(0,16);
}

function CompetitionForm({ existing, close, saved, onError }: {
  existing?: Competition; close: () => void; saved: (id: string) => void; onError: (error: unknown) => void;
}) {
  const [pending,setPending] = useState(false);
  const [error,setError] = useState("");
  const locked=useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(locked.current) return;
    const fields=new FormData(event.currentTarget);
    const name=String(fields.get("name") ?? "").trim();
    const rules=String(fields.get("rules") ?? "").trim();
    const start=new Date(String(fields.get("start")));
    const end=new Date(String(fields.get("end")));
    if(!name || !rules || !(start.getTime()>Date.now()) || !(end.getTime()>start.getTime())) {
      setError("Enter a name, rules, and a future date range with the end after the start.");
      return;
    }
    locked.current=true;
    setPending(true);
    setError("");
    const session=captureSession();
    try {
      const value=await competitionApi.save({name,rules,startsAt:start.toISOString(),endsAt:end.toISOString()},existing?.id);
      if(sessionIsCurrent(session)) saved(value.id);
    } catch(failure) {
      if(sessionIsCurrent(session)) { setError(errorMessage(failure)); onError(failure); }
    } finally { locked.current=false; setPending(false); }
  }
  return <form onSubmit={submit} className={card+" max-w-2xl space-y-3"}
    aria-label={existing ? "Edit competition" : "Create competition"}>
    <h3 className="font-semibold">{existing ? "Edit competition" : "Create competition"}</h3>
    <label className="block text-sm">Name<input className={input} name="name" maxLength={100} required defaultValue={existing?.name} /></label>
    <label className="block text-sm">Rules<textarea className={input} name="rules" rows={4} maxLength={2000} required defaultValue={existing?.rules} /></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block min-w-0 text-sm">Scheduled start (local time)<input className={input} name="start" type="datetime-local" required defaultValue={localValue(existing?.starts_at)} /></label>
      <label className="block min-w-0 text-sm">Scheduled end (local time)<input className={input} name="end" type="datetime-local" required defaultValue={localValue(existing?.ends_at)} /></label>
    </div>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <div className="flex gap-2">
      <button className={primary} disabled={pending}>{pending ? "Saving..." : "Save competition"}</button>
      <button className={button} type="button" disabled={pending} onClick={close}>Close form</button>
    </div>
  </form>;
}
