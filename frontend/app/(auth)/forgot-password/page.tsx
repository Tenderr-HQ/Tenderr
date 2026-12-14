"use client";

import { toast, focusInvalid } from "@/lib/toast";

import { useRef, useState, type FormEvent } from "react";
import { BackToLogin, EmailFlowButton, EmailFlowCard, emailInputClass } from "@/components/auth/EmailFlowCard";
import { requestPasswordReset } from "@/lib/api/auth";
import { toApiError } from "@/lib/api/errors";

export default function ForgotPasswordPage() {
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const [emailInvalid, setEmailInvalid] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || sent) return;

    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    submitting.current = true;
    setPending(true);

    setEmailInvalid(false);
    try {
      await requestPasswordReset(email);
      toast.success("If an account exists, a password reset link will be sent.");
      setSent(true);
    } catch (error) {
      const { status } = toApiError(error);
      setEmailInvalid(status === 400);
      if (status === 400) requestAnimationFrame(() => focusInvalid(document.getElementById("reset-email")));
      if (status === 400) toast.error("Enter a valid email address and try again.");
      else if (status === 429) toast.error("Too many requests. Please wait a few minutes and try again.");
      else toast.error("We couldn't submit your request. Please try again.");
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (sent) {
    return (
      <EmailFlowCard title="Check your inbox" description="If an account exists for that email address, you'll receive a link to reset your password." tone="success">
        <BackToLogin />
      </EmailFlowCard>
    );
  }

  return (
    <EmailFlowCard title="Forgot your password?" description="Enter your Ornder account email to request a password reset link.">
      <form onSubmit={handleSubmit} className="space-y-4" aria-busy={pending}>
        <div>
          <label htmlFor="reset-email" className="mb-2 block text-sm font-medium text-foreground">Email address</label>
          <input
            id="reset-email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            required
            disabled={pending}
            aria-invalid={emailInvalid}
            className={emailInputClass}
          />
        </div>
        <EmailFlowButton type="submit" pending={pending}>{pending ? "Requesting link…" : "Send reset link"}</EmailFlowButton>
      </form>
      <BackToLogin />
    </EmailFlowCard>
  );
}
