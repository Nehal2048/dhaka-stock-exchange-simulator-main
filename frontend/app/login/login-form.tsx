"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, readLinkParams, token } from "@/lib/api";
import {
  Field,
  FormError,
  FormNotice,
  linkClass,
  SubmitButton,
} from "../components/auth-card";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    // Coming from the "confirm your email" link: Supabase gives us a token, so log straight in.
    const link = readLinkParams();
    const linkToken = link.get("access_token");
    if (linkToken) {
      token.set(linkToken);
      router.replace("/");
      return;
    }
    const resetDone =
      new URLSearchParams(window.location.search).get("reset") === "success";
    // The URL only exists in the browser, so this can't be read during prerender.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setError(link.get("error_description"));
    setNotice(resetDone ? "Password updated. Log in with your new password." : null);
  }, [router]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setNotice(null);
    setPending(true);
    try {
      await api.login(String(form.get("email")), String(form.get("password")));
      router.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormNotice message={notice} />
      <FormError message={error} />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
      />
      <div>
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <Link
          href="/forgot-password"
          className={`${linkClass} mt-1.5 inline-block text-xs`}
        >
          Forgot password?
        </Link>
      </div>
      <SubmitButton pending={pending}>Log in</SubmitButton>
    </form>
  );
}
