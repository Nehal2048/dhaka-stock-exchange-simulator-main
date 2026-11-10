"use client";

import Link from "next/link";
import { useLogin } from "./use-login";
import {
  Field,
  FormError,
  FormNotice,
  linkClass,
  SubmitButton,
} from "../components/auth-card";

export function LoginForm() {
  const { error, notice, logoutMessage, pending, onSubmit } = useLogin();

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormNotice message={notice} />
      <FormNotice message={logoutMessage} />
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
