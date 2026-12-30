"use client";

import ConfirmMutation from "@/components/ConfirmMutation";
import { logoutAll } from "@/lib/api/auth";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getCachedMe } from "@/lib/api/accounts";

export default function AccountSecurityPage() {
  const [email, setEmail] = useState("Loading email...");
  useEffect(() => {
    let active = true;
    getCachedMe().then(user => {
      if (active) setEmail(user.email || "Email unavailable");
    }).catch(() => { if (active) setEmail("Unable to load email."); });
    return () => { active = false; };
  }, []);

  return (
    <div className="mx-auto max-w-4xl space-y-8 text-foreground transition-colors duration-200">
      {/* Heading */}
      <div>
        <Link
          href="/settings"
          className="mb-4 inline-flex items-center gap-2 text-sm text-muted transition hover:text-foreground"
        >
          <span>←</span> Back to settings
        </Link>

        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
          Account security
        </h1>

        <p className="mt-2 text-sm text-muted">
          Manage your account details and keep your Ornder account secure.
        </p>
      </div>

      <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-6">
        <h2 className="font-semibold">Email address</h2>
        <p className="my-2 break-all" role="status">{email}</p>
        <p className="text-sm text-muted">Changing your email address is currently unavailable.</p>
      </section>

      {/* Password */}
      <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Password
            </h2>
            <p className="mt-1 text-sm text-muted">
              Keep your account protected with a strong, unique password.
            </p>
          </div>

          <Link
            href="/settings/change-password"
            className="w-fit rounded-xl border border-purple-500/30 px-4 py-2.5 text-sm font-semibold text-purple-500 transition hover:bg-purple-500/10"
          >
            Reset password
          </Link>
        </div>
      </section>

      {/* Active sessions */}
      <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Active sessions
            </h2>
            <p className="mt-1 text-sm text-muted">
              Review recorded sign-ins on your account.
            </p>
          </div>

          <Link
            href="/settings/active-sessions"
            className="w-fit rounded-xl border border-purple-500/30 px-4 py-2.5 text-sm font-semibold text-purple-500 transition hover:bg-purple-500/10"
          >
            View session history
          </Link>
        </div>
      </section>

      <section className="rounded-2xl border border-theme bg-surface p-5">
        <h2 className="font-semibold">Sign out everywhere</h2>
        <ConfirmMutation action="Log out of all devices" title="Log out of all devices?"
          description="This will sign you out here and request sign-out on your other devices. Other devices may retain access until their tokens expire."
          run={logoutAll} />
      </section>

      {/* Security tips */}
      <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-6">
        <h2 className="text-base font-semibold text-foreground">
          Security recommendations
        </h2>

        <div className="mt-5 space-y-4">
          {[
            {
              title: "Use a strong password",
              description:
                "Choose a password that is difficult to guess and avoid reusing passwords.",
            },
            {
              title: "Keep your email secure",
              description:
                "Make sure you can access the email address connected to your account.",
            },
            {
              title: "Review your active sessions",
              description:
                "Review unfamiliar sign-ins and contact support if you suspect account misuse.",
            },
          ].map((tip, index) => (
            <div key={tip.title} className="flex gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-sm font-semibold text-purple-500">
                {index + 1}
              </div>

              <div>
                <h3 className="text-sm font-medium text-foreground">
                  {tip.title}
                </h3>
                <p className="mt-1 text-sm leading-6 text-muted">
                  {tip.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
