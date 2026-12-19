"use client";

import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { captureSession, sessionIsCurrent } from "@/lib/session-lifecycle";
import { bdt } from "@/lib/wallet-api";

export type SectionProps = { changed: number; onError: (error: unknown) => void };

export const card = "rounded-xl border border-border bg-surface p-4 sm:p-5";
export const button = "rounded-lg border border-border-strong px-3 py-2 text-sm font-medium hover:bg-surface-muted disabled:opacity-50";
export const primary = "rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50";
export const input = "w-full rounded-lg border border-border-strong bg-surface px-3 py-2 text-sm focus:outline-2 focus:outline-primary";

const currency = new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT" });
export const money = (value: number | string | null) => value === null ? "Unavailable" : typeof value === "string" ? bdt(value) : currency.format(value);
export const dateTime = (value: string | null) => value
  ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
  : "Not recorded";

export const actionLabels: Record<string, string> = {
  ban: "Ban account", unban: "Remove ban", timeout: "Apply timeout",
  remove_timeout: "End timeout", restore_account: "Restore account access",
  restrict_comments: "Restrict comments", restore_comments: "Restore comments",
  set_starting_capital: "Update starting capital", set_role: "Change role",
};

export function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 400) return "Check the values and try again.";
    if (error.status === 403) return "This operation is not permitted. Check your administrator access and the account's current restrictions.";
    if (error.status === 404) return "This record is no longer available.";
    if (error.status === 409) return "This change conflicts with the current state. Refresh before retrying.";
    if (error.status === 401) return "Your session has expired.";
  }
  return "The server could not complete this request. Please try again.";
}

export function useResource<T>(load: () => Promise<T>, changed: number, onError: (error: unknown) => void) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ load: typeof load; changed: number; attempt: number; data?: T; error?: string }>();
  useEffect(() => {
    let active = true;
    const session = captureSession();
    void load().then(
      (data) => {
        if (active && sessionIsCurrent(session)) setState({ load, changed, attempt, data });
      },
      (failure) => {
        if (!active || !sessionIsCurrent(session)) return;
        setState({ load, changed, attempt, error: errorMessage(failure) });
        onError(failure);
      },
    );
    return () => { active = false; };
  }, [load, changed, attempt, onError]);

  const current = state?.load === load && state.changed === changed && state.attempt === attempt ? state : undefined;
  return { data: current?.data, error: current?.error, retry: () => setAttempt(n => n + 1) };
}

export function Pending({ error, retry }: { error?: string; retry: () => void }) {
  return error ? <div className={card}><p role="alert" className="mb-3 text-sm text-danger">{error}</p>
    <button className={button} onClick={retry}>Retry</button></div>
    : <p className="text-sm text-muted" role="status">Loading...</p>;
}

export function Pagination({ previous, next }: { previous?: () => void; next?: () => void }) {
  return <nav aria-label="Pagination" className="flex justify-end gap-2">
    <button className={button} disabled={!previous} onClick={previous}>Previous</button>
    <button className={button} disabled={!next} onClick={next}>Next</button>
  </nav>;
}
