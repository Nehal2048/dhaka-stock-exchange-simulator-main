import type { Metadata } from "next";
import Link from "next/link";
import { GuestRoute } from "../components/guest-route";
import { AuthCard } from "../components/auth-card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · DSE Simulator" };

export default function LoginPage() {
  return (
    <GuestRoute emailLink>
    <AuthCard
      showHomeLink
      title="Welcome back"
      subtitle="Log in to your simulator account."
      footer={
        <>
          New here?{" "}
          <Link
            href="/signup"
            className="font-medium text-link hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthCard>
    </GuestRoute>
  );
}
