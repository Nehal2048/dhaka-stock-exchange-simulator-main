"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, ApiError, token } from "@/lib/api";
import { profileRequest } from "@/lib/profile-api";
import { captureSession, queueGuestSession, sessionIsCurrent, waitForGuestSession } from "@/lib/session-lifecycle";

// Prevent an older localStorage-only session or a restored page from flashing a guest form.
const precheck = "try{if(localStorage.getItem('dse.accessToken'))document.currentScript.parentElement.hidden=true}catch{}";

export function GuestRoute({ children, emailLink = false }: { children: ReactNode; emailLink?: boolean }) {
  const content = useRef<HTMLDivElement>(null);
  const [issue, setIssue] = useState<"restricted" | "unavailable" | null>(null);

  useEffect(() => {
    let pending: AbortController | undefined;
    let revision = 0;
    function check() {
      const region = content.current;
      if (!region) return;
      pending?.abort();
      const checkRevision = ++revision;
      const hash = new URLSearchParams(location.hash.slice(1));
      if (!token.get() || (emailLink && (hash.has("access_token") || hash.has("error_description")))) {
        region.hidden = false;
        setIssue(null);
        return;
      }
      region.hidden = true;
      const session = captureSession();
      const controller = new AbortController();
      pending = controller;
      const current = () => revision === checkRevision && !controller.signal.aborted && sessionIsCurrent(session);
      const timer = window.setTimeout(() => {
        if (current()) setIssue("unavailable");
        controller.abort();
      }, 12_000);
      void profileRequest("/auth/me", undefined, "GET", controller.signal)
        .then(async () => {
          if (!current()) return;
          await queueGuestSession(token.get());
          if (current()) location.replace("/dashboard");
        })
        .catch(async (error: unknown) => {
          if (!current()) return;
          if (error instanceof ApiError && error.status === 401) {
            token.clear();
            localStorage.removeItem("dse.refreshToken");
            const cleared = captureSession();
            await waitForGuestSession();
            if (revision !== checkRevision || !sessionIsCurrent(cleared)) return;
            if (location.pathname === "/login") region.hidden = false;
            else location.replace("/login");
          } else {
            setIssue(error instanceof ApiError && error.status === 403 ? "restricted" : "unavailable");
          }
        })
        .finally(() => window.clearTimeout(timer));
    }

    function suspend() {
      ++revision;
      pending?.abort();
      if (content.current) content.current.hidden = true;
    }

    window.addEventListener("pageshow", check);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("storage", checkSessionChange);
    function checkSessionChange(event: StorageEvent) {
      if (event.key === null || event.key === "dse.session.revision" || event.key === "dse.accessToken") check();
    }
    // Defer the first check until the guest content has hydrated.
    const initial = window.setTimeout(check, 0);
    return () => {
      window.clearTimeout(initial);
      ++revision;
      pending?.abort();
      window.removeEventListener("pageshow", check);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("storage", checkSessionChange);
    };
  }, [emailLink]);

  return <>
    <div ref={content} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: precheck }} />
      {children}
    </div>
    {issue && <main className="mx-auto w-full max-w-md space-y-4 px-5 py-14">
      <p role="alert">{issue === "restricted" ? "Account access is restricted." : "Could not check your session. Try again."}</p>
      {issue === "unavailable" && <button className="text-link underline" onClick={() => location.reload()}>Retry</button>}
      <button className="block text-link underline" onClick={async () => {
        void api.logout();
        await waitForGuestSession();
        location.replace("/login");
      }}>Sign in with another account</button>
    </main>}
  </>;
}
