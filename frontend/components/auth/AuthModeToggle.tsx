"use client";

import Link from "next/link";

interface AuthModeToggleProps {
  active: "login" | "signup";
}

export default function AuthModeToggle({
  active,
}: AuthModeToggleProps) {
  return (
    <div className="relative grid h-10 w-full grid-cols-2 rounded-lg border border-theme bg-surface-elevated p-0.5">
      {/* Animated active background */}
      <div
        className={`absolute bottom-0.5 top-0.5 w-[calc(50%-2px)] rounded-md bg-gradient-to-r from-purple-600 to-violet-600 shadow-md shadow-purple-600/25 transition-transform duration-300 ease-in-out ${
          active === "signup" ? "translate-x-full" : "translate-x-0"
        }`}
      />

      <Link
        href="/login"
        aria-current={active === "login" ? "page" : undefined}
        className={`relative z-10 flex items-center justify-center rounded-md text-[13px] font-medium transition-colors duration-300 ${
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
        className={`relative z-10 flex items-center justify-center rounded-md text-[13px] font-medium transition-colors duration-300 ${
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