"use client";

import { toast } from "@/lib/toast";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { BackToLogin, EmailFlowButton, EmailFlowCard, EmailFlowLink } from "@/components/auth/EmailFlowCard";
import { clearCachedMe, getCachedMe } from "@/lib/api/accounts";
import { resendVerificationEmail, verifyEmail, verifyToken } from "@/lib/api/auth";
import { toApiError } from "@/lib/api/errors";

type Verification = "missing" | "verified" | "invalid" | "unavailable";
type VerificationResult = { verification: Verification; signedIn: boolean; accountVerified: boolean };

const messages = {
  missing: ["Verify your email", "Open the verification link we sent to your inbox. If the link is missing, you can request a new one after signing in."],
  verified: ["Email verified", "Your email address has been confirmed. You're ready to continue to Ornder."],
  invalid: ["This link can't be used", "It may be invalid, expired, or already used. Sign in or request a fresh link to continue."],
  unavailable: ["We couldn't verify your email", "There was a problem reaching Ornder. Try checking the link again."],
};

async function checkVerification(token: string): Promise<VerificationResult> {
  let verification: Verification = "missing";
  if (token) {
    try {
      await verifyEmail(token);
      clearCachedMe();
      verification = "verified";
    } catch (error) {
      verification = toApiError(error).status === 400 ? "invalid" : "unavailable";
    }
  }

  const signedIn = await verifyToken();
  const account = signedIn ? await getCachedMe().catch(() => null) : null;
  return { verification, signedIn, accountVerified: account?.is_email_verified === true };
}

export default function VerifyEmailForm() {
  const token = useSearchParams().get("token")?.trim() ?? "";
  return <VerificationFlow key={token} token={token} />;
}

function VerificationFlow({ token }: { token: string }) {
  const request = useRef<Promise<VerificationResult> | null>(null);
  const resendInFlight = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);


  useEffect(() => {
    let active = true;
    // Reuse the request across effect replays so a single-use link is submitted once.
    request.current ??= checkVerification(token);
    void request.current.then((outcome) => {
      if (!active) return;
      setResult(outcome);
      if (outcome.verification === "verified") toast.success("Email verified successfully.");
      if (outcome.verification === "invalid") toast.error("Invalid or expired verification link.");
      if (outcome.verification === "unavailable") toast.error("Unable to verify your email. Please try again.");
    });
    return () => { active = false; };
  }, [token, attempt]);

  async function handleResend() {
    if (resendInFlight.current || resent) return;
    resendInFlight.current = true;
    setResending(true);

    try {
      const outcome = await resendVerificationEmail();
      if (outcome === "already-verified") {
        clearCachedMe();
        await getCachedMe().catch(() => null);
        toast.info("Your email is already verified.");
        setResult({ verification: "verified", signedIn: true, accountVerified: true });
      } else {
        toast.success("Verification email sent. Check your inbox.");
        setResent(true);
      }
    } catch (error) {
      const { status } = toApiError(error);
      if (status === 429) toast.error("Too many requests. Please wait a few minutes and try again.");
      else if (status === 401 || status === 403) toast.error("Your session has expired. Sign in again to request a new link.");
      else toast.error("We couldn't send a new link. Please try again.");
    } finally {
      resendInFlight.current = false;
      setResending(false);
    }
  }

  if (!result) {
    return <EmailFlowCard title={token ? "Verifying your email" : "Checking your session"} description="Please wait a moment." tone="loading" />;
  }

  const { verification, signedIn, accountVerified } = result;
  const success = verification === "verified" || (verification === "missing" && accountVerified);
  const [title, description] = messages[success ? "verified" : verification];
  return (
    <EmailFlowCard title={title} description={description} tone={success ? "success" : token ? "error" : "default"}>
      {success || accountVerified ? (
        <EmailFlowLink href={signedIn ? "/home" : "/login"}>{signedIn ? "Continue to Ornder" : "Go to login"}</EmailFlowLink>
      ) : (
        <div className="space-y-3">
          {verification === "unavailable" && (
            <EmailFlowButton type="button" onClick={() => {
              request.current = null;
              setResult(null);
              setAttempt(attempt + 1);
            }}>Try again</EmailFlowButton>
          )}
          {signedIn && !resent && (
            <EmailFlowButton type="button" pending={resending} onClick={handleResend}>
              {resending ? "Sending link…" : "Resend verification email"}
            </EmailFlowButton>
          )}
          <BackToLogin />
        </div>
      )}
    </EmailFlowCard>
  );
}
