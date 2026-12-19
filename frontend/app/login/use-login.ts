"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { waitForGuestSession } from "@/lib/session-lifecycle";
import { api, readLinkParams, token } from "@/lib/api";
import {
  getLogoutNotice,
  subscribeLogoutNotice,
  restoreLogoutNotice,
} from "@/lib/logout-state";
export function useLogin() {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const logoutNotice = useSyncExternalStore(
    subscribeLogoutNotice,
    getLogoutNotice,
    () => null,
  );

  useEffect(() => {
    restoreLogoutNotice();
    // Coming from the "confirm your email" link: Supabase gives us a token, so log straight in.
    if (new URLSearchParams(location.hash.slice(1)).get("type") === "recovery") {
      location.replace("/reset-password" + location.hash);
      return;
    }
    const link = readLinkParams();
    const linkToken = link.get("access_token");
    if (linkToken) {
      token.set(linkToken);
      const refresh = link.get("refresh_token");
      if (refresh) localStorage.setItem("dse.refreshToken", refresh);
      void waitForGuestSession().then(() => location.replace("/dashboard"));
      return;
    }
    const resetDone =
      new URLSearchParams(window.location.search).get("reset") === "success";
    // The URL only exists in the browser, so this can't be read during prerender.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(link.get("error_description"));
    setNotice(
      resetDone ? "Password updated. Log in with your new password." : null,
    );
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setNotice(null);
    setPending(true);
    try {
      await api.login(String(form.get("email")), String(form.get("password")));
      location.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setPending(false);
    }
  }

  const logoutMessage =
    logoutNotice === "pending"
      ? "Signed out on this device. Confirming server sign-out..."
      : logoutNotice === "revoked"
        ? "Signed out. Server session revocation confirmed; existing access tokens expire at their configured expiry."
        : logoutNotice === "local"
          ? "Signed out on this device. Server sign-out could not be confirmed."
          : null;
  return { error, notice, logoutMessage, pending, onSubmit };
}
