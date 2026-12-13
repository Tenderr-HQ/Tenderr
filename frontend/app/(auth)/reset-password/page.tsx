import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailFlowCard } from "@/components/auth/EmailFlowCard";
import ResetPasswordForm from "./ResetPasswordForm";

export const metadata: Metadata = {
  title: "Reset your password | Ornder",
  referrer: "strict-origin",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<EmailFlowCard title="Opening your reset link" description="Please wait a moment." tone="loading" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
