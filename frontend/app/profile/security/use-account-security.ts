"use client";
import {
  beginSessionChange,
  sessionIsCurrent,
} from "../../../lib/session-lifecycle";
import { useRef, useState } from "react";
import { token } from "@/lib/api";
import {
  profileApi,
  saveSession,
  type SecurityStatus,
} from "@/lib/profile-api";
export function useAccountSecurity() {
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [factor, setFactor] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const removalLock = useRef(false);
  const [removing, setRemoving] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  async function run(action: () => Promise<void>) {
    if (needsSignIn) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setPending(false);
    }
  }

  function loadAuthenticators() {
    return run(async () => {
      const data = await profileApi.security();
      setStatus(data);
      setFactor(data.factors[0]?.id || "");
    });
  }
  function enroll() {
    return run(async () => {
      const data = await profileApi.security<{
        id: string;
        totp: { secret: string };
      }>("enroll");
      setFactor(data.id);
      setSecret(data.totp.secret);
    });
  }
  function verify(reload: () => Promise<void>) {
    const ticket = beginSessionChange();
    return run(async () => {
      const data = await profileApi.security<{
        accessToken: string;
        refreshToken: string;
      }>("verify", factor, code);
      if (!sessionIsCurrent(ticket)) return;
      saveSession(data);
      setSecret("");
      setCode("");
      setMessage("Authenticator verified. Your session is now AAL2.");
      const updated = await profileApi.security();
      setStatus(updated);
      setFactor(
        updated.factors.find((f) => f.id === factor)?.id ??
          updated.factors[0]?.id ??
          "",
      );
      await reload();
    });
  }
  function requestEmailChange() {
    return run(async () => setMessage((await profileApi.email(email)).message));
  }
  function canStartRemoval() {
    return !removalLock.current && !pending && !needsSignIn;
  }
  function removeAuthenticator(selected: string, reload: () => Promise<void>) {
    if (!canStartRemoval()) return;
    const ticket = beginSessionChange();
    removalLock.current = true;
    setRemoving(true);
    return run(async () => {
      try {
        const result = await profileApi.removeAuthenticator(selected);
        if (!sessionIsCurrent(ticket)) return;
        setSecret("");
        setCode("");
        setFactor("");
        setStatus(result.status);
        setMessage(result.message);
        if (result.reauthenticationRequired || !result.session) {
          setNeedsSignIn(true);
          token.clear();
          localStorage.removeItem("dse.refreshToken");
          return;
        }
        saveSession(result.session);
        setFactor(result.status?.factors[0]?.id ?? "");
        try {
          await reload();
        } catch {
          setError(
            "Authenticator removed, but the account display could not refresh. Reload before making further changes.",
          );
        }
      } finally {
        removalLock.current = false;
        setRemoving(false);
      }
    });
  }
  return {
    status,
    factor,
    setFactor,
    secret,
    code,
    setCode,
    email,
    setEmail,
    message,
    error,
    pending,
    removing,
    needsSignIn,
    loadAuthenticators,
    enroll,
    verify,
    requestEmailChange,
    canStartRemoval,
    removeAuthenticator,
  };
}
