"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import {
  Field,
  FormError,
  FormNotice,
  SubmitButton,
} from "../components/auth-card";

export function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setPending(true);
    try {
      const { message } = await api.forgotPassword(String(form.get("email")));
      setSent(message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the email");
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-3 text-sm">
        <FormNotice message={sent} />
        <p className="text-zinc-500 dark:text-zinc-400">
          The link expires in an hour. No email after a few minutes? Check your
          spam folder.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormError message={error} />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
      />
      <SubmitButton pending={pending}>Send reset link</SubmitButton>
    </form>
  );
}
