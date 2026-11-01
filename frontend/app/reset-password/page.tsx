import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, linkClass } from "../components/auth-card";
import { ResetPasswordForm } from "./reset-password-form";

export const metadata: Metadata = { title: "Set new password · DSE Simulator" };

export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="Set a new password"
      subtitle="Choose a new password for your account."
      footer={
        <Link href="/login" className={linkClass}>
          Back to log in
        </Link>
      }
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
