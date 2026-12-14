"use client";

import { toast } from "@/lib/toast";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { BackToLogin, EmailFlowButton, EmailFlowCard, EmailFlowLink, emailInputClass } from "@/components/auth/EmailFlowCard";
import { clearCachedMe } from "@/lib/api/accounts";
import { confirmPasswordReset } from "@/lib/api/auth";
import { toApiError } from "@/lib/api/errors";

const passwordRules = [
  { label: "At least 8 characters", test: (value: string) => [...value].length >= 8 },
  { label: "An uppercase letter", test: (value: string) => /[A-Z]/.test(value) },
  { label: "A lowercase letter", test: (value: string) => /[a-z]/.test(value) },
  { label: "A number", test: (value: string) => /\p{Decimal_Number}/u.test(value) },
  { label: "A special character", test: (value: string) => /[^\p{Letter}\p{Number}_\s]/u.test(value) },
];

function PasswordInput({ id, label, disabled, invalid, describedBy, children, onChange }: {
  id: string;
  label: string;
  disabled: boolean;
  invalid: boolean;
  describedBy?: string;
  children?: ReactNode;
  onChange?: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-foreground">{label}</label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          autoComplete="new-password"
          required
          disabled={disabled}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(event) => onChange?.(event.target.value)}
          className={emailInputClass + " pr-14"}
        />
        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          className="absolute inset-y-1 right-1 grid w-11 place-items-center rounded-lg text-foreground hover:bg-[var(--primary-soft)] focus-visible:outline-2 focus-visible:outline-[var(--primary)]"
        >
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
      {children}
    </div>
  );
}

export default function ResetPasswordForm() {
  const token = useSearchParams().get("token")?.trim() ?? "";
  if (!token) return <UnusableLink missing />;
  return <PasswordResetFlow key={token} token={token} />;
}

function UnusableLink({ missing = false }: { missing?: boolean }) {
  useEffect(() => {
    toast.error(missing ? "Reset link missing." : "Invalid or expired password reset link.");
  }, [missing]);
  return (
    <EmailFlowCard
      title={missing ? "Reset link missing" : "This reset link can't be used"}
      description={missing
        ? "Open the full link from your email or request a new password reset link."
        : "The link may be invalid, expired, or already used. Request a new one to reset your password."}
      tone="error"
    >
      <EmailFlowLink href="/forgot-password">Request a new reset link</EmailFlowLink>
      <BackToLogin />
    </EmailFlowCard>
  );
}

function PasswordResetFlow({ token }: { token: string }) {
  const submitting = useRef(false);
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<"form" | "invalid" | "success">("form");
  const [error, setError] = useState<{ field?: "password" | "confirmation"; message: string } | null>(null);
  const rules = passwordRules.map(({ label, test }) => ({ label, met: test(password.trim()) }));
  const strength = rules.filter(({ met }) => met).length;

  function invalid(field: "password" | "confirmation", message: string) {
    setError({ field, message });
    toast.error(message);
    requestAnimationFrame(() => document.getElementById(field)?.focus());
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || result !== "form") return;

    const confirmation = String(new FormData(event.currentTarget).get("confirmation"));
    if (strength < passwordRules.length) {
      invalid("password", "Your password must meet all five requirements.");
      return;
    }
    if (password !== confirmation) {
      invalid("confirmation", "Your passwords do not match.");
      return;
    }

    submitting.current = true;
    setPending(true);
    setError(null);
    try {
      await confirmPasswordReset({ token, new_password: password, new_password_confirm: confirmation });
      clearCachedMe();
      toast.success("Password reset successfully.");
      setResult("success");
    } catch (error) {
      const { status, fields, code } = toApiError(error);
      if (status === 400 && (fields.token || code === "invalid_token")) {
        setResult("invalid");
      } else if (status === 400 && fields.new_password_confirm) {
        invalid("confirmation", "Your passwords do not match.");
      } else if (status === 400) {
        invalid("password", "Ornder rejected this password. Check the requirements and try a different password.");
      } else if (status === 429) {
        toast.error("Too many requests. Please wait a few minutes and try again.");
      } else {
        toast.error("We couldn't reset your password. Please try again.");
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (result === "invalid") return <UnusableLink />;
  if (result === "success") {
    return (
      <EmailFlowCard title="Password updated" description="You can now sign in to Ornder with your new password." tone="success">
        <EmailFlowLink href="/login" onNavigate={(event) => {
          event.preventDefault();
          // Recheck the route after the proxy has cleared the session cookies.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/login");
        }}>Go to login</EmailFlowLink>
      </EmailFlowCard>
    );
  }

  return (
    <EmailFlowCard title="Choose a new password" description="Use a password you haven't used on another account.">
      <form onSubmit={handleSubmit} className="space-y-4" aria-busy={pending}>
        <PasswordInput id="password" label="New password" disabled={pending} invalid={error?.field === "password"}
          describedBy="password-rules" onChange={setPassword}>
          <div id="password-rules" className="mt-3 space-y-2 text-xs text-[var(--muted)]">
            <p id="password-strength-label">Password strength · {strength} of {passwordRules.length} requirements met</p>
            <progress aria-labelledby="password-strength-label" value={strength} max={passwordRules.length} className="h-2 w-full overflow-hidden rounded-full accent-purple-600" />
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2">
              {rules.map(({ label, met }) => (
                <li key={label} className={met ? "font-medium text-foreground" : undefined}>
                  <span aria-hidden="true">{met ? "✓ " : "○ "}</span>
                  <span className="sr-only">{met ? "Met: " : "Required: "}</span>{label}
                </li>
              ))}
            </ul>
          </div>
        </PasswordInput>
        <PasswordInput id="confirmation" label="Confirm password" disabled={pending} invalid={error?.field === "confirmation"}
           />
        <EmailFlowButton type="submit" pending={pending}>{pending ? "Updating password…" : "Reset password"}</EmailFlowButton>
      </form>
      <BackToLogin />
    </EmailFlowCard>
  );
}
