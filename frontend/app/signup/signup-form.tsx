"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import {
  Field,
  FormError,
  FormNotice,
  SubmitButton,
} from "../components/auth-card";

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== form.get("confirmPassword")) {
      setError("Passwords do not match");
      return;
    }
    setError(null);
    setPending(true);
    try {
      const email = String(form.get("email"));
      const loggedIn = await api.signup(
        String(form.get("name")),
        email,
        String(form.get("phone")),
        password,
      );
      if (loggedIn) {
        router.replace("/");
      } else {
        setConfirmEmail(email);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed");
      setPending(false);
    }
  }

  if (confirmEmail) {
    return (
      <div className="space-y-3 text-sm">
        <FormNotice message="Account created. One more step." />
        <p>
          We sent a confirmation link to <strong>{confirmEmail}</strong>. Open
          it to activate your account and log in.
        </p>
        <p className="text-zinc-500 dark:text-zinc-400">
          No email after a few minutes? Check your spam folder.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormError message={error} />
      <Field
        label="Full name"
        name="name"
        autoComplete="name"
        maxLength={100}
        required
      />
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        required
      />
      <Field
        label="Phone"
        name="phone"
        type="tel"
        autoComplete="tel"
        placeholder="01712345678"
        pattern="(\+?88)?01[3-9][0-9]{8}"
        title="Bangladeshi mobile number, e.g. 01712345678"
        required
      />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        maxLength={72}
        hint="At least 8 characters."
        required
      />
      <Field
        label="Confirm password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
      />
      <SubmitButton pending={pending}>Create account</SubmitButton>
    </form>
  );
}
