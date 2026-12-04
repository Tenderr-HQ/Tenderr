"use client";

import Link from "next/link";

interface AuthModeToggleProps {
  active: "login" | "signup";
}

export default function AuthModeToggle({
  active,
}: AuthModeToggleProps) {
  return (
    <div className="relative mb-8 grid h-12 w-full grid-cols-2 rounded-xl border border-theme bg-surface-elevated p-1">
      {/* Animated active background */}
      <div
        className={`absolute bottom-1 top-1 w-[calc(50%-4px)] rounded-lg bg-purple-600 shadow-md shadow-purple-600/20 transition-transform duration-300 ease-in-out ${
          active === "signup" ? "translate-x-full" : "translate-x-0"
        }`}
      />

      <Link
        href="/login"
        aria-current={active === "login" ? "page" : undefined}
        className={`relative z-10 flex items-center justify-center rounded-lg text-sm font-semibold transition-colors duration-300 ${
          active === "login"
            ? "text-white"
            : "text-muted hover:text-foreground"
        }`}
      >
        Sign in
      </Link>

      <Link
        href="/signup"
        aria-current={active === "signup" ? "page" : undefined}
        className={`relative z-10 flex items-center justify-center rounded-lg text-sm font-semibold transition-colors duration-300 ${
          active === "signup"
            ? "text-white"
            : "text-muted hover:text-foreground"
        }`}
      >
        Create account
      </Link>
    </div>
  );
}