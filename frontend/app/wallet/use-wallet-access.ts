"use client";
import {
  beginSessionChange,
  sessionIsCurrent,
} from "../../lib/session-lifecycle";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { profileApi, saveSession } from "@/lib/profile-api";
import { walletApi, type WalletAccess } from "@/lib/wallet-api";
export function useWalletAccess() {
  const router = useRouter();
  const [access, setAccess] = useState<WalletAccess | null>(null);
  const [checking, setChecking] = useState(true);
  const [code, setCode] = useState("");
  const [factor, setFactor] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const alive = useRef(true);
  const generation = useRef(0);
  function failure(e: unknown) {
    if (e instanceof ApiError && e.status === 401) router.replace("/login");
    setError(
      e instanceof Error
        ? e.message
        : "Wallet security is unavailable. Try again.",
    );
  }
  async function check() {
    const request = ++generation.current;
    setAccess(null);
    setChecking(true);
    setError("");
    try {
      const next = await walletApi.getAccess();
      if (!alive.current || request !== generation.current) return;
      if (typeof next.allowed !== "boolean" || !Array.isArray(next.factors))
        throw new Error("Wallet security could not be checked. Try again.");
      setAccess(next);
      setFactor(next.factors[0]?.id ?? "");
    } catch (e) {
      if (alive.current && request === generation.current) failure(e);
    } finally {
      if (alive.current && request === generation.current) setChecking(false);
    }
  }
  function invalidate() {
    generation.current++;
  }
  useEffect(() => {
    let active = true;
    alive.current = true;
    Promise.resolve().then(() => {
      if (active) void check();
    });
    const recheck = () => {
      setCode("");
      void check();
    };
    const storage = (e: StorageEvent) => {
      if (!e.key || e.key === "dse.accessToken") recheck();
    };
    window.addEventListener("dse:wallet-step-up-required", recheck);
    window.addEventListener("storage", storage);
    return () => {
      active = false;
      alive.current = false;
      invalidate();
      window.removeEventListener("dse:wallet-step-up-required", recheck);
      window.removeEventListener("storage", storage);
    };
    // The server owns eligibility; this hook only coordinates requests and session updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function verify() {
    if (lock.current || !access?.requiresMfa || !factor) return;
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the current six-digit authenticator code.");
      return;
    }
    const ticket = beginSessionChange();
    const request = generation.current;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const session = await profileApi.security<{
        accessToken: string;
        refreshToken: string;
      }>("verify", factor, code);
      if (!alive.current || request !== generation.current) return;
      if (!session.accessToken || !session.refreshToken)
        throw new Error(
          "Verification could not refresh your session. Sign in again.",
        );
      if (!sessionIsCurrent(ticket)) return;
      saveSession(session);
      setCode("");
      await check();
    } catch (e) {
      if (alive.current) failure(e);
    } finally {
      lock.current = false;
      if (alive.current) {
        setPending(false);
        setCode("");
      }
    }
  }
  return {
    access,
    checking,
    code,
    setCode,
    factor,
    setFactor,
    pending,
    error,
    check,
    verify,
  };
}
