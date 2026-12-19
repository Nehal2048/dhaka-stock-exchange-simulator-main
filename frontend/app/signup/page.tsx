import type { Metadata } from "next";
import Link from "next/link";
import { GuestRoute } from "../components/guest-route";
import { AuthCard } from "../components/auth-card";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Sign up · DSE Simulator" };

export default function SignupPage() {
  return (
    <GuestRoute>
    <AuthCard
      showHomeLink
      title="Create your account"
      subtitle="Practice trading on the Dhaka Stock Exchange, risk free."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-link hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      <SignupForm />
    </AuthCard>
    </GuestRoute>
  );
}
