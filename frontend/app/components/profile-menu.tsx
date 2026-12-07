"use client";

// Profile icon in the site header. Clicking it opens a small menu with the user's name,
// the admin pages (admins only), the theme switch and the log-out button.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { api, token, type User } from "@/lib/api";
import { ThemeToggle } from "./theme-toggle";

// Admin pages, shown only to admins.
const adminLinks = [
  { href: "/admin", label: "Admin dashboard" }, // Feature 17 · Toha
  { href: "/admin/sync", label: "Market data sync" }, // Feature 7 · Nehal
];

// Name, email and role come from /auth/me the first time the menu opens, then are reused
// while navigating.
let cachedUser: Pick<User, "name" | "email" | "role"> | null = null;

export function ProfileMenu({ userName }: { userName?: string }) {
  const router = useRouter();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState(cachedUser);

  // Fetch name, email and role the first time the menu opens.
  useEffect(() => {
    if (!open || user || !token.get()) return;
    api
      .me()
      .then((me) => {
        cachedUser = { name: me.name, email: me.email, role: me.role };
        setUser(cachedUser);
      })
      .catch(() => {});
  }, [open, user]);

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

  const name = userName || user?.name || "";
  const initial = name.trim().slice(0, 1).toUpperCase();

  function logout() {
    cachedUser = null;
    setOpen(false);
    api.logout();
    router.replace("/login");
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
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
            <p className="truncate font-medium text-foreground" title={name}>
              {name || "Loading…"}
            </p>
            {user?.email && (
              <p className="truncate text-xs text-muted" title={user.email}>
                {user.email}
              </p>
            )}
          </div>
          {user?.role === "admin" && (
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
