"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, readLinkParams } from "@/lib/api";
import {
  Field,
  FormError,
  linkClass,
  SubmitButton,
} from "../components/auth-card";

type LinkState =
  | { status: "checking" }
  | { status: "invalid"; message: string }
  | { status: "ready"; accessToken: string };

export function ResetPasswordForm() {
  const router = useRouter();
  const [link, setLink] = useState<LinkState>({ status: "checking" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    // The emailed link lands here as /reset-password#access_token=…&type=recovery
    const params = readLinkParams();
    const accessToken = params.get("access_token");
    const next: LinkState =
      accessToken && params.get("type") === "recovery"
        ? { status: "ready", accessToken }
        : {
            status: "invalid",
            message:
              params.get("error_description") ??
              "Open this page from the reset link in your email.",
          };
    // The URL hash only exists in the browser, so it can't seed state during prerender.
    // eslint-disable-next-line react-hooks/set-state-in-effect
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
    try {
      await api.resetPassword(link.accessToken, password);
      router.replace("/login?reset=success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset password");
      setPending(false);
    }
  }

  if (link.status === "checking") {
    return <p className="text-sm text-zinc-500">Checking your reset link…</p>;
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
