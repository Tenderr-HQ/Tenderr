
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Settings } from "lucide-react";

import Logo from "../ui/Logo";
import { getMe } from "@/lib/api/accounts";

type CurrentUser = Awaited<ReturnType<typeof getMe>>;

export default function Header() {
  const [currentUser, setCurrentUser] =
    useState<CurrentUser | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        const user = await getMe();

        if (mounted) {
          setCurrentUser(user);
        }
      } catch (error) {
        console.error("Unable to load header user:", error);
      }
    }

    loadUser();

    return () => {
      mounted = false;
    };
  }, []);

  const displayName =
    currentUser?.display_name ||
    currentUser?.username ||
    "Your Account";

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-theme bg-background/90 px-4 text-foreground backdrop-blur-xl transition-colors duration-200 lg:hidden">
      {/* Logo */}
      <Logo size="small" />

      <nav className="flex items-center gap-3">
        {/* Notifications */}
        <Link
          href="/notifications"
          aria-label="Notifications"
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-surface-elevated hover:text-foreground"
        >
          <Bell size={21} />
        </Link>

        {/* Settings */}
        <Link
          href="/settings"
          aria-label="Settings"
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-surface-elevated hover:text-foreground"
        >
          <Settings size={21} />
        </Link>

        {/* User profile picture */}
        <Link
          href="/profile"
          aria-label="Your profile"
          title={displayName}
          className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-purple-500/40 bg-purple-600 text-sm font-semibold text-white transition hover:border-purple-500"
        >
          {currentUser?.avatar_url ? (
            <img
              src={currentUser.avatar_url}
              alt={`${displayName}'s profile`}
              className="h-full w-full object-cover"
            />
          ) : (
            initials || "U"
          )}
        </Link>
      </nav>
    </header>
  );
}