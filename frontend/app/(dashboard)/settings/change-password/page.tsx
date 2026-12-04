
"use client";

import { useState } from "react";
import Link from "next/link";

export default function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const passwordIsStrong =
    newPassword.length >= 8 &&
    /[A-Z]/.test(newPassword) &&
    /[a-z]/.test(newPassword) &&
    /[0-9]/.test(newPassword);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setSuccess(false);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("Please complete all fields.");
      return;
    }

    if (!passwordIsStrong) {
      setError(
        "Your new password must contain at least 8 characters, including uppercase, lowercase and a number."
      );
      return;
    }

    if (currentPassword === newPassword) {
      setError(
        "Your new password must be different from your current password."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Your new passwords do not match.");
      return;
    }

    // Demo only: connect this form to your Django password-change endpoint.
    setSuccess(true);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const passwordField = (
    label: string,
    value: string,
    setValue: (value: string) => void,
    visible: boolean,
    setVisible: (value: boolean) => void,
    id: string,
    placeholder: string
  ) => (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block text-sm font-medium text-foreground"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          autoComplete={
            id === "current-password" ? "current-password" : "new-password"
          }
          className="w-full rounded-xl border border-theme bg-surface-elevated px-4 py-3 pr-20 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-purple-500"
        />

        <button
          type="button"
          onClick={() => setVisible(!visible)}
          className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-purple-500 hover:text-purple-400"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <Link
          href="/settings"
          className="mb-4 inline-flex items-center gap-2 text-sm text-muted transition hover:text-foreground"
        >
          <span>←</span> Back to settings
        </Link>

        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
          Change password
        </h1>

        <p className="mt-2 text-sm text-muted">
          Update your password to keep your account secure.
        </p>
      </div>

      <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-7">
        {success && (
          <div className="mb-6 rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-600 dark:text-green-300">
            Password validation passed. Connect the Django API to save the
            password securely.
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-500"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {passwordField(
            "Current password",
            currentPassword,
            setCurrentPassword,
            showCurrent,
            setShowCurrent,
            "current-password",
            "Enter your current password"
          )}

          <div className="border-t border-theme" />

          {passwordField(
            "New password",
            newPassword,
            setNewPassword,
            showNew,
            setShowNew,
            "new-password",
            "Enter your new password"
          )}

          <div className="rounded-xl bg-surface-elevated p-4">
            <p className="mb-3 text-xs font-semibold text-foreground">
              Your password should contain:
            </p>

            <div className="space-y-2 text-xs">
              {[
                {
                  label: "At least 8 characters",
                  valid: newPassword.length >= 8,
                },
                {
                  label: "One uppercase letter",
                  valid: /[A-Z]/.test(newPassword),
                },
                {
                  label: "One lowercase letter",
                  valid: /[a-z]/.test(newPassword),
                },
                {
                  label: "One number",
                  valid: /[0-9]/.test(newPassword),
                },
              ].map((rule) => (
                <div
                  key={rule.label}
                  className={`flex items-center gap-2 ${
                    rule.valid ? "text-green-500" : "text-muted"
                  }`}
                >
                  <span>{rule.valid ? "✓" : "○"}</span>
                  {rule.label}
                </div>
              ))}
            </div>
          </div>

          {passwordField(
            "Confirm new password",
            confirmPassword,
            setConfirmPassword,
            showConfirm,
            setShowConfirm,
            "confirm-password",
            "Enter your new password again"
          )}

          {confirmPassword && (
            <p
              className={`text-xs ${
                confirmPassword === newPassword
                  ? "text-green-500"
                  : "text-red-500"
              }`}
            >
              {confirmPassword === newPassword
                ? "Passwords match."
                : "Passwords do not match."}
            </p>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-purple-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-purple-500 sm:w-auto"
          >
            Update password
          </button>
        </form>
      </section>

      <div className="rounded-xl border border-theme bg-surface p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Security reminder
        </h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Never share your password with anyone. Use a unique password for
          Tenderr and avoid saving it on shared devices.
        </p>
      </div>
    </div>
  );
}