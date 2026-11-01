import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "../components/auth-card";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Sign up · DSE Simulator" };

export default function SignupPage() {
  return (
    <AuthCard
      title="Create your account"
      subtitle="Practice trading on the Dhaka Stock Exchange, risk free."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
          >
            Log in
          </Link>
        </>
      }
    >
      <SignupForm />
    </AuthCard>
  );
}
