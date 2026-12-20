"use client";

// Profile icon in the site header. Clicking it opens a small menu with the user's name,
// the admin pages (admins only), the theme switch and the log-out button.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ApiError, api, token, type User } from "@/lib/api";
import { captureSession, sessionIsCurrent, waitForGuestSession, type SessionTicket } from "@/lib/session-lifecycle";
import { profileRequest } from "@/lib/profile-api";
import { ThemeToggle } from "./theme-toggle";

// Admin pages, shown only to admins.
const adminLinks = [
  { href: "/admin", label: "Admin dashboard" },
  { href: "/admin/sync", label: "Market data sync" },
];

type MenuProfile = Pick<User, "name" | "email" | "role" | "aal">;
type MenuState =
  | { status: "loading"; preview?: MenuProfile }
  | { status: "signedOut" | "restricted" | "unavailable" }
  | { status: "ready"; user: MenuProfile };

const profileCacheDuration = 60_000;
type CachedProfile = { session: SessionTicket; user: MenuProfile; cachedAt: number };

function reusableProfile(value: CachedProfile | null) {
  if (value && sessionIsCurrent(value.session) && Date.now() - value.cachedAt < profileCacheDuration) return value.user;
}

export function ProfileMenu({ userName }: { userName?: string }) {
  const router = useRouter();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const profileCache = useRef<CachedProfile | null>(null);
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<MenuState>({ status: "signedOut" });
  const user = state.status === "ready" ? state.user : null;
  const presentation = user ?? (state.status === "loading" ? state.preview : undefined);

  // Refresh admin identity on open and reuse recent regular account presentation.
  useEffect(() => {
    if (!open || !token.get()) return;
    let active = true;
    const session = captureSession();
    const controller = new AbortController();
    const isCurrent = () => active && sessionIsCurrent(session);
    let deadline: number | undefined;
    const cached = reusableProfile(profileCache.current);
    // An administrator link always requires a fresh response for this menu opening.
    if (!cached || cached.role === "admin") {
      deadline = window.setTimeout(() => {
        controller.abort();
        if (isCurrent()) {
          profileCache.current = null;
          setState({ status: "unavailable" });
        }
      }, 12_000);

      void profileRequest<User>("/auth/me", undefined, "GET", controller.signal)
        .then((me) => {
          if (isCurrent() && !controller.signal.aborted) {
            const user = { name: me.name, email: me.email, role: me.role, aal: me.aal };
            profileCache.current = { session, user, cachedAt: Date.now() };
            setState({ status: "ready", user });
          }
        })
        .catch((error: unknown) => {
          if (!isCurrent() || controller.signal.aborted) return;
          profileCache.current = null;
          const status = error instanceof ApiError ? error.status : 0;
          setState({ status: status === 401 ? "signedOut" : status === 403 ? "restricted" : "unavailable" });
        })
        .finally(() => window.clearTimeout(deadline));
    }

    function onStorage(event: StorageEvent) {
      if ((event.key === null || event.key === "dse.session.revision" || event.key === "dse.accessToken") &&
          !sessionIsCurrent(session)) {
        active = false;
        profileCache.current = null;
        controller.abort();
        setState({ status: "signedOut" });
        setOpen(false);
      }
    }
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(deadline);
      window.removeEventListener("storage", onStorage);
    };
  }, [open, attempt]);

  // Close on a click outside the menu or on Escape.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const name = user?.name || userName || "";
  const initial = name.trim().slice(0, 1).toUpperCase();

  function loadProfile() {
    const signedIn = Boolean(token.get());
    const cached = signedIn ? reusableProfile(profileCache.current) : undefined;
    if (!signedIn) setState({ status: "signedOut" });
    else if (cached && cached.role !== "admin") setState({ status: "ready", user: cached });
    else setState({ status: "loading", preview: cached });
    setAttempt(n => n + 1);
    setOpen(true);
  }

  async function logout() {
    profileCache.current = null;
    setState({ status: "signedOut" });
    setOpen(false);
    void api.logout();
    await waitForGuestSession();
    router.replace("/");
    router.refresh();
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => { if (open) setOpen(false); else loadProfile(); }}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="Account menu"
        title={name || "Account"}
        className={`flex h-9 w-9 items-center justify-center rounded-full border text-sm font-semibold transition ${
          open
            ? "border-primary bg-primary text-primary-foreground"
            : "border-border-strong bg-surface-muted text-foreground hover:border-primary"
        }`}
      >
        {initial || (
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21a8 8 0 0 1 16 0" />
          </svg>
        )}
      </button>

      {open && (
        <div
          id={menuId}
          className="absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-border bg-surface p-2 text-sm shadow-lg"
        >
          <div className="px-3 py-2">
            {presentation && <>
              <p className="truncate font-medium text-foreground" title={presentation.name}>{presentation.name}</p>
              {presentation.email && <p className="truncate text-xs text-muted" title={presentation.email}>{presentation.email}</p>}
            </>}
            {state.status === "loading" && <p role="status" className="text-muted">Loading profile…</p>}
            {state.status === "signedOut" && <Link href="/login" className="text-link" onClick={() => setOpen(false)}>Sign in</Link>}
            {state.status === "restricted" && <p role="alert" className="text-danger">Account access is restricted.</p>}
            {state.status === "unavailable" && <>
              <p role="alert" className="text-danger">Profile is temporarily unavailable.</p>
              <button type="button" className="mt-1 text-link" onClick={loadProfile}>Retry profile</button>
            </>}
          </div>
          {user?.role === "admin" && user.aal === "aal2" && (
            <>
              <div className="my-1 border-t border-border" />
              <p className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted">
                Admin
              </p>
              {adminLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-3 py-2 text-foreground transition hover:bg-surface-muted"
                >
                  {link.label}
                </Link>
              ))}
            </>
          )}
          <div className="my-1 border-t border-border" />
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <span className="text-muted">Theme</span>
            <ThemeToggle />
          </div>
          <div className="my-1 border-t border-border" />
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-medium text-danger transition hover:bg-danger-bg"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
