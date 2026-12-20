"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiError, token } from "@/lib/api";
import { captureSession, sessionIsCurrent } from "@/lib/session-lifecycle";
import { adminApi, type AuditEvent } from "@/lib/admin-api";
import { CompetitionView } from "../competitions/competition-view";
import { Settings, Users } from "./admin-management";

import { actionLabels, button, card, dateTime, money, Pagination, Pending, primary,
  type SectionProps, useResource } from "./admin-ui";

const integer = new Intl.NumberFormat("en-BD");

function AuditRows({ events }: { events: AuditEvent[] }) {
  if (!events.length) return <p className="text-sm text-muted">No administrative events recorded.</p>;
  return <ul className="divide-y divide-border">
    {events.map(event => <li key={event.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <strong className="text-sm">{actionLabels[event.action] ?? event.action}</strong>
        <time className="text-xs text-muted" dateTime={event.occurredAt}>{dateTime(event.occurredAt)}</time>
      </div>
      <p className="break-words text-sm">{event.reason}</p>
      <p className="break-all text-xs text-muted">Administrator {event.actorId}</p>
      {event.targetId && <p className="break-all text-xs text-muted">Target {event.targetId}</p>}
    </li>)}
  </ul>;
}

function Overview({ changed, onError }: SectionProps) {
  const result = useResource(adminApi.overview, changed, onError);
  const data = result.data;
  if (!data) return <Pending {...result} />;
  const metrics = [
    ["Registered users", integer.format(data.users)], ["Active accounts", integer.format(data.active)],
    ["Permanently banned", integer.format(data.banned)], ["Active timeouts", integer.format(data.timedOut)],
    ["Comment restricted", integer.format(data.commentRestricted)],
    ["Effective starting capital", money(data.startingCapital)],
    ["Last successful market sync", dateTime(data.lastSync)],
  ];
  return <div className="space-y-5">
    <dl className="grid grid-cols-1 gap-3 min-[375px]:grid-cols-2 lg:grid-cols-4">
      {metrics.map(([label, value]) => <div key={label} className={card + (label === "Effective starting capital" ? " min-[375px]:col-span-2 lg:col-span-1" : "")}>
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="mt-2 break-words text-lg font-semibold tabular-nums">{value}</dd>
      </div>)}
    </dl>
    <p className="text-sm text-muted">Permanent bans take precedence over timeouts. Comment restrictions are counted independently.</p>
    <section className={card} aria-label="Recent administrative activity">
      <h2 className="mb-4 font-semibold">Recent administrative activity</h2>
      <AuditRows events={data.recentActivity} />
    </section>
  </div>;
}

function Audit({ changed, onError }: SectionProps) {
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1);
  const load = useCallback(() => adminApi.audit({ cursor }), [cursor]);
  const result = useResource(load, changed, onError);
  return <section className={card} aria-label="Audit history">
    <h2 className="mb-4 font-semibold">Audit history</h2>
    {result.data ? <AuditRows events={result.data.items} /> : <Pending {...result} />}
    <div className="mt-4">
      <Pagination previous={pages.length ? () => setPages(pages.slice(0, -1)) : undefined}
        next={result.data?.nextCursor ? () => setPages([...pages, result.data!.nextCursor!]) : undefined} />
    </div>
  </section>;
}

const sections = ["Overview", "Users", "Starting capital", "Audit history", "Competitions"] as const;
type Access = "checking" | "allowed" | "login" | "forbidden" | "mfa" | "unavailable";

export function AdminView() {
  const router = useRouter();
  const [section, setSection] = useState<(typeof sections)[number]>("Overview");
  const [access, setAccess] = useState<Access>("checking");
  const [changed, setChanged] = useState(0);
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  const recheck = useCallback(() => {
    setAccess("checking");
    setNotice("");
    setRevision(n => n + 1);
  }, []);
  useEffect(() => {
    let active = true;
    let latest = 0;
    function login() {
      setAccess("login");
      router.replace("/login");
    }
    async function check() {
      const checkId = ++latest;
      const session = captureSession();
      if (!token.get()) { if (active) login(); return; }
      try {
        const me = await adminApi.identity();
        if (!active || checkId !== latest || !sessionIsCurrent(session)) return;
        setAccess(me.role !== "admin" ? "forbidden" : me.aal !== "aal2" ? "mfa" : "allowed");
      } catch (error) {
        if (!active || checkId !== latest || !sessionIsCurrent(session)) return;
        if (error instanceof ApiError && error.status === 401) { token.clear(); login(); }
        else setAccess(error instanceof ApiError && error.status === 403 ? "forbidden" : "unavailable");
      }
    }
    function storage(event: StorageEvent) {
      if (event.key === null || event.key === "dse.session.revision" || event.key === "dse.accessToken") recheck();
    }
    window.addEventListener("storage", storage);
    window.addEventListener("focus", check);
    void check();
    return () => {
      active = false;
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", check);
    };
  }, [revision, router, recheck]);

  const onError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) recheck();
    if (error instanceof ApiError && error.status === 403) {
      const ticket = captureSession();
      void adminApi.identity().then(me => {
        if (sessionIsCurrent(ticket) && (me.role !== "admin" || me.aal !== "aal2")) recheck();
      }, () => { if (sessionIsCurrent(ticket)) recheck(); });
    }
  }, [recheck]);
  function saved(message: string) {
    setNotice(message);
    setChanged(n => n + 1);
  }

  return <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 space-y-5 px-4 py-6 sm:px-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">Admin dashboard</h1>
      {access === "allowed" && <Link href="/admin/sync" className={button}>Market data sync</Link>}
    </header>
    {(access === "checking" || access === "login") && <p role="status" className="text-sm text-muted">
      {access === "login" ? "Redirecting to sign in..." : "Checking administrator access..."}
    </p>}
    {access === "forbidden" && <p role="alert" className={card}>Administrator access is unavailable for this account.</p>}
    {access === "mfa" && <div className={card}><p role="alert" className="mb-3">Verify your authenticator to open the admin dashboard.</p>
      <Link className={primary} href="/profile/security">Security &amp; MFA</Link></div>}
    {access === "unavailable" && <Pending error="Could not verify administrator access." retry={recheck} />}
    {access === "allowed" && <>
      <nav aria-label="Admin sections" className="flex flex-wrap gap-2 border-b border-border pb-3">
        {sections.map(label => <button key={label} aria-current={section === label ? "page" : undefined}
          onClick={() => setSection(label)} className={section === label ? primary : button}>{label}</button>)}
      </nav>
      <p role="status" className={notice ? "text-sm text-foreground" : "sr-only"}>{notice}</p>
      {section === "Overview" && <Overview changed={changed} onError={onError} />}
      {section === "Users" && <Users changed={changed} onError={onError} saved={saved} />}
      {section === "Starting capital" && <Settings changed={changed} onError={onError} saved={saved} />}
      {section === "Audit history" && <Audit changed={changed} onError={onError} />}
      {section === "Competitions" && <CompetitionView admin onAccessError={onError} /> }
    </>}
  </main>;
}
