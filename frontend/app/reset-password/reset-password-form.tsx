"use client";

import Link from "next/link";
import { captureSession, sessionIsCurrent, waitForGuestSession } from "../../lib/session-lifecycle";
import { useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { api, readLinkParams, token } from "@/lib/api";
import {
  Field,
  FormError,
  linkClass,
  SubmitButton,
} from "../components/auth-card";

type LinkState =
  | { status: "checking" }
  | { status: "invalid"; message: string }
  | { status: "ready"; accessToken: string; refreshToken: string };

export function ResetPasswordForm() {
  const router = useRouter();
  const initialized = useRef(false);
  const [link, setLink] = useState<LinkState>({ status: "checking" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    // The emailed link lands here as /reset-password#access_token=…&type=recovery
    const params = readLinkParams();
    const accessToken = params.get("access_token") ?? token.get();
    const refreshToken =
      params.get("refresh_token") ?? localStorage.getItem("dse.refreshToken");
    if (accessToken && refreshToken) {
      token.set(accessToken);
      localStorage.setItem("dse.refreshToken", refreshToken);
    }
    const next: LinkState =
      accessToken && refreshToken
        ? { status: "ready", accessToken, refreshToken }
        : {
            status: "invalid",
            message:
              params.get("error_description") ??
              "Open this page from the reset link in your email.",
          };
    // The URL hash only exists in the browser, so it can't seed state during prerender.
    setLink(next);
  }, []);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (link.status !== "ready") return;
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirmPassword")) {
      setError("Passwords do not match");
      return;
    }
    setError(null);
    setPending(true);
    const ticket = captureSession();
    try {
      await api.resetPassword(
        token.get() ?? link.accessToken,
        password,
        localStorage.getItem("dse.refreshToken") ?? link.refreshToken,
      );
      if (!sessionIsCurrent(ticket)) return;
      void api.logout();
      await waitForGuestSession();
      router.replace("/login?reset=success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password");
      setPending(false);
    }
  }

  if (link.status === "checking") {
    return <p className="text-sm text-muted">Checking your reset link…</p>;
  }

  if (link.status === "invalid") {
    return (
      <div className="space-y-3 text-sm">
        <FormError message={link.message} />
        <Link href="/forgot-password" className={linkClass}>
          Request a new reset link
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormError message={error} />
      <Link href="/profile/security" className={linkClass}>
        Have an authenticator? Verify it before updating your password.
      </Link>
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={72}
        hint="At least 8 characters."
        required
      />
      <Field
        label="Confirm new password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
      />
      <SubmitButton pending={pending}>Update password</SubmitButton>
    </form>
  );
}
