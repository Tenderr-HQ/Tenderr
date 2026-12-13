import type { Metadata } from "next";
import { Suspense } from "react";
import { EmailFlowCard } from "@/components/auth/EmailFlowCard";
import VerifyEmailForm from "./VerifyEmailForm";

export const metadata: Metadata = {
  title: "Verify your email | Ornder",
  referrer: "strict-origin",
  robots: { index: false, follow: false },
};

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<EmailFlowCard title="Checking your link" description="Please wait a moment." tone="loading" />}>
      <VerifyEmailForm />
    </Suspense>
  );
}
