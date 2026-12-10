"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Settings,
  UserRound,
  Users,
  UserPlus,
  LogOut,
  CircleHelp,
  AlertCircle,
} from "lucide-react";

import Logo from "../ui/Logo";
import { getCachedMe } from "@/lib/api/accounts";
import { logout } from "@/lib/api/auth";
import { useUnreadNotifications } from "@/lib/hooks/useUnreadNotifications";

type CurrentUser = Awaited<ReturnType<typeof getCachedMe>>;

export default function Header() {
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const accountRef = useRef<HTMLDivElement>(null);
  const { unreadCount } = useUnreadNotifications();

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      try {
        const user = await getCachedMe();
        if (mounted) setCurrentUser(user);
      } catch (error) {
        console.error("Unable to load header user:", error);
      }
    }

    void loadUser();

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
        setLogoutError("");
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setLogoutError("");
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const displayName =
    currentUser?.display_name || currentUser?.username || "Your Account";

  const username = currentUser?.username
    ? `@${currentUser.username}`
    : "Personal profile";

  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError("");

    try {
      await logout();
      setMenuOpen(false);
      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error("Logout failed:", error);
      setLogoutError("Unable to log out. Please try again.");
      setLoggingOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-[68px] items-center justify-between border-b border-theme bg-background/90 px-4 text-foreground backdrop-blur-xl transition-colors duration-200 lg:hidden">
      <Logo size="small" />

      <nav className="flex items-center gap-2">
        {/* Notifications */}
        <Link
          href="/notifications"
          aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
          className="relative flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-surface-elevated hover:text-foreground"
        >
          <Bell size={21} />
          {unreadCount > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </Link>

        {/* Settings */}
        <Link
          href="/settings"
          aria-label="Settings"
          className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition hover:bg-surface-elevated hover:text-foreground"
        >
          <Settings size={21} />
        </Link>

        {/* Account menu */}
        <div ref={accountRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setMenuOpen((previous) => !previous);
              setLogoutError("");
            }}
            aria-label="Open account menu"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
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
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-50 mt-3 w-[min(288px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-theme bg-surface p-2 shadow-2xl"
            >
              <div className="border-b border-theme px-3 py-3">
                <p className="truncate text-sm font-semibold">{displayName}</p>
                <p className="truncate text-xs text-muted">{username}</p>
              </div>

              <div className="space-y-1 py-2">
                <Link
                  href="/profile"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition hover:bg-surface-elevated"
                >
                  <UserRound size={18} />
                  My profile
                </Link>

                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition hover:bg-surface-elevated"
                >
                  <Users size={18} />
                  Manage accounts
                </Link>

                <div className="flex items-center justify-between rounded-xl px-3 py-3 text-sm text-muted">
                  <span className="flex items-center gap-3">
                    <UserPlus size={18} />
                    Switch account
                  </span>
                  <span className="text-[10px]">Soon</span>
                </div>

                <Link
                  href="/settings"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition hover:bg-surface-elevated"
                >
                  <Settings size={18} />
                  Account settings
                </Link>

                <div className="flex items-center justify-between rounded-xl px-3 py-3 text-sm text-muted">
                  <span className="flex items-center gap-3">
                    <CircleHelp size={18} />
                    Help and support
                  </span>
                  <span className="text-[10px]">Soon</span>
                </div>
              </div>

              {logoutError && (
                <p className="flex items-center gap-2 px-3 py-2 text-xs text-red-500">
                  <AlertCircle size={14} />
                  {logoutError}
                </p>
              )}

              <div className="border-t border-theme pt-2">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-red-500 transition hover:bg-red-500/10 disabled:opacity-50"
                >
                  <LogOut size={18} />
                  {loggingOut ? "Logging out..." : "Log out"}
                </button>
              </div>
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}
