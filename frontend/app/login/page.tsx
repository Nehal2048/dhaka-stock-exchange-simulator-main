import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "../components/auth-card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · DSE Simulator" };

export default function LoginPage() {
  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to your simulator account."
      footer={
        <>
          New here?{" "}
          <Link
            href="/signup"
            className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthCard>
  );
}
