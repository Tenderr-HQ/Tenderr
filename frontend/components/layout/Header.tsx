
"use client";

import Link from "next/link";
import { Bell, Settings, UserRound } from "lucide-react";
import Logo from "../ui/Logo";

export default function Header() {
  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-theme bg-background/90 px-4 text-foreground backdrop-blur-xl transition-colors duration-200 lg:hidden">
      <Logo size="small" />

      <nav className="flex items-center gap-2">
        <Link
          href="/profile"
          aria-label="Profile"
          title="Profile"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-surface-elevated hover:text-foreground"
        >
          <UserRound size={21} />
        </Link>

        <Link
          href="/notifications"
          aria-label="Notifications"
          title="Notifications"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-surface-elevated hover:text-foreground"
        >
          <Bell size={21} />
        </Link>

        <Link
          href="/settings"
          aria-label="Settings"
          title="Settings"
          className="flex h-10 w-10 items-center justify-center rounded-xl text-muted transition hover:bg-surface-elevated hover:text-foreground"
        >
          <Settings size={21} />
        </Link>
      </nav>
    </header>
  );
}