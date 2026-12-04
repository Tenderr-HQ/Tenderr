
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  FileText,
  Bookmark,
  Plus,
  Users,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  BadgeCheck,
  type LucideIcon,
  Settings,
  Bell,
  UserRound,
  LogOut,
  UserPlus,
  CircleHelp,
  AlertCircle,
} from "lucide-react";

import Logo from "../ui/Logo";
import { getMe } from "@/lib/api/accounts";
import { logout } from "@/lib/api/auth";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

type CurrentUser = Awaited<ReturnType<typeof getMe>>;

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

const navigation: NavItem[] = [
  { label: "Home", href: "/home", icon: Home },
  { label: "Communities", href: "/communities", icon: Users },
];

const personal: NavItem[] = [
  { label: "My Posts", href: "/my-posts", icon: FileText },
  { label: "Saved Posts", href: "/saved", icon: Bookmark },
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "Settings", href: "/settings", icon: Settings },
];

export default function Sidebar({ collapsed, onToggle }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;

    const loadUser = async () => {
      try {
        const user = await getMe();
        if (mounted) setCurrentUser(user);
      } catch (error) {
        console.error("Unable to load sidebar user:", error);
      }
    };

    loadUser();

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

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/home";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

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

  const renderLinks = (items: NavItem[]) =>
    items.map((item) => {
      const active = isActive(item.href);
      const Icon = item.icon;

      return (
        <Link
          key={item.href}
          href={item.href}
          aria-current={active ? "page" : undefined}
          title={collapsed ? item.label : undefined}
          className={`flex items-center ${
            collapsed ? "justify-center px-2" : "gap-3 px-4"
          } rounded-xl py-3 text-sm font-medium transition-colors duration-200 ${
            active
              ? "bg-purple-500/10 text-purple-500"
              : "text-muted hover:bg-surface-elevated hover:text-foreground"
          }`}
        >
          <Icon className="h-5 w-5 shrink-0" />
          {!collapsed && <span>{item.label}</span>}
        </Link>
      );
    });

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-theme bg-surface py-7 text-foreground transition-[width,background-color,border-color] duration-300 lg:flex ${
        collapsed ? "w-20 px-3" : "w-64 px-5"
      }`}
    >
      {/* Logo */}
      <div className="flex items-center justify-center">
        {collapsed ? (
          <span className="text-2xl font-bold text-purple-500">T</span>
        ) : (
          <Logo size="medium" />
        )}
      </div>

      {/* Create post */}
      <Link
        href="/create-post"
        title={collapsed ? "Create a post" : undefined}
        className={`mt-10 flex items-center justify-center rounded-xl bg-purple-600 py-3 text-sm font-semibold text-white transition-colors duration-200 hover:bg-purple-500 ${
          collapsed ? "px-2" : "gap-2 px-4"
        }`}
      >
        <Plus className="h-5 w-5 shrink-0" />
        {!collapsed && "Create a post"}
      </Link>

      {/* Main navigation */}
      <nav className="mt-9 space-y-2">
        {!collapsed && (
          <p className="mb-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Menu
          </p>
        )}
        {renderLinks(navigation)}
      </nav>

      {/* Personal navigation */}
      <nav className="mt-9 space-y-2">
        {!collapsed && (
          <p className="mb-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-muted">
            Personal
          </p>
        )}
        {renderLinks(personal)}
      </nav>

      {/* Account menu */}
      <div ref={accountRef} className="relative mt-auto border-t border-theme pt-5">
        <button
          type="button"
          onClick={() => {
            setMenuOpen((previous) => !previous);
            setLogoutError("");
          }}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          title={collapsed ? `${displayName} — Account menu` : undefined}
          className={`flex w-full min-w-0 items-center rounded-xl py-2 transition-colors duration-200 hover:bg-surface-elevated ${
            collapsed ? "justify-center" : "gap-3 px-2"
          }`}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-purple-500/30 bg-purple-600 font-semibold text-white">
            {currentUser?.avatar_url ? (
              <img
                src={currentUser.avatar_url}
                alt={`${displayName}'s profile`}
                className="h-full w-full object-cover"
              />
            ) : (
              initials || "U"
            )}
          </div>

          {!collapsed && (
            <>
              <div className="min-w-0 flex-1 text-left">
                <div className="flex min-w-0 items-center gap-1">
                  <p className="truncate text-sm font-semibold">
                    {displayName}
                  </p>
                  {currentUser?.is_verified_admin && (
                    <BadgeCheck
                      className="h-4 w-4 shrink-0 text-purple-500"
                      fill="currentColor"
                    />
                  )}
                </div>
                <p className="truncate text-xs text-muted">{username}</p>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-muted transition-transform ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </>
          )}
        </button>

        {/* Dropdown */}
        {menuOpen && (
          <div
            role="menu"
            className={`absolute bottom-0 z-50 w-64 overflow-hidden rounded-2xl border border-theme bg-surface p-2 shadow-2xl ${
              collapsed ? "left-full ml-3" : "left-0"
            }`}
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
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:bg-surface-elevated"
              >
                <UserRound size={18} />
                My profile
              </Link>

              <Link
                href="/settings"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:bg-surface-elevated"
              >
                <Users size={18} />
                Manage accounts
              </Link>

              <div className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-muted">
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
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:bg-surface-elevated"
              >
                <Settings size={18} />
                Account settings
              </Link>

              <div className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-muted">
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
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-500 transition hover:bg-red-500/10 disabled:opacity-50"
              >
                <LogOut size={18} />
                {loggingOut ? "Logging out..." : "Log out"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Collapse toggle */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="absolute -right-3 top-24 flex h-7 w-7 items-center justify-center rounded-full border border-theme bg-surface-elevated text-muted shadow-lg transition-colors duration-200 hover:bg-purple-600 hover:text-white"
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>
    </aside>
  );
}