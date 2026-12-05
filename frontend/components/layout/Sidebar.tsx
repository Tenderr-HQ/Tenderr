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
          className={`group relative flex items-center rounded-xl py-2.5 text-sm font-medium outline-none transition-all duration-300 ease-in-out focus-visible:ring-2 focus-visible:ring-purple-500/60 ${
            collapsed ? "px-[19px]" : "px-3.5"
          } ${
            active
              ? "bg-gradient-to-r from-purple-500/15 to-purple-500/5 text-purple-500 shadow-sm ring-1 ring-inset ring-purple-500/20"
              : "text-muted hover:bg-surface-elevated hover:text-foreground"
          }`}
        >
          {active && (
            <span
              className={`absolute -left-5 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-purple-500 transition-opacity duration-300 ${
                collapsed ? "opacity-0" : "opacity-100"
              }`}
            />
          )}
          <Icon
            className={`h-[18px] w-[18px] shrink-0 transition-transform duration-200 ${
              active ? "" : "group-hover:scale-110"
            }`}
          />
          <span
            className={`overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
              collapsed ? "ml-0 max-w-0 opacity-0" : "ml-3 max-w-[180px] opacity-100"
            }`}
          >
            {item.label}
          </span>
        </Link>
      );
    });

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-theme bg-surface/80 py-6 text-foreground backdrop-blur-xl transition-[width,padding,background-color,border-color] duration-300 ease-in-out will-change-[width] lg:flex ${
        collapsed ? "w-20 px-3" : "w-64 px-5"
      }`}
    >
      {/* Logo (hidden when collapsed, space is kept so nothing shifts) */}
      <div
        aria-hidden={collapsed}
        className={`flex min-h-10 items-center justify-center overflow-hidden transition-all duration-300 ease-in-out ${
          collapsed ? "pointer-events-none scale-90 opacity-0" : "scale-100 opacity-100"
        }`}
      >
        <Logo size="medium" />
      </div>

      {/* Create post */}
      <Link
        href="/create-post"
        title={collapsed ? "Create a post" : undefined}
        className={`mt-8 flex items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-purple-500 to-purple-700 py-3 text-sm font-semibold text-white shadow-lg shadow-purple-600/25 outline-none transition-all duration-300 ease-in-out hover:-translate-y-0.5 hover:shadow-xl hover:shadow-purple-600/40 focus-visible:ring-2 focus-visible:ring-purple-400 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent active:translate-y-0 ${
          collapsed ? "px-2" : "px-4"
        }`}
      >
        <Plus className="h-5 w-5 shrink-0" />
        <span
          className={`overflow-hidden whitespace-nowrap transition-all duration-300 ease-in-out ${
            collapsed ? "ml-0 max-w-0 opacity-0" : "ml-2 max-w-[140px] opacity-100"
          }`}
        >
          Create a post
        </span>
      </Link>

      {/* Main navigation */}
      <nav className="mt-8 space-y-1">
        <p
          className={`mb-2 px-3.5 text-[11px] font-semibold uppercase tracking-widest text-muted/70 transition-opacity duration-200 ${
            collapsed ? "opacity-0" : "opacity-100"
          }`}
        >
          Menu
        </p>
        {renderLinks(navigation)}
      </nav>

      {/* Personal navigation */}
      <nav className="mt-8 space-y-1">
        <p
          className={`mb-2 px-3.5 text-[11px] font-semibold uppercase tracking-widest text-muted/70 transition-opacity duration-200 ${
            collapsed ? "opacity-0" : "opacity-100"
          }`}
        >
          Personal
        </p>
        {renderLinks(personal)}
      </nav>

      {/* Account menu */}
      <div ref={accountRef} className="relative mt-auto border-t border-theme pt-4">
        <button
          type="button"
          onClick={() => {
            setMenuOpen((previous) => !previous);
            setLogoutError("");
          }}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          title={collapsed ? `${displayName} — Account menu` : undefined}
          className={`flex w-full min-w-0 items-center rounded-xl px-2 py-2 outline-none transition-all duration-300 ease-in-out hover:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-purple-500/60 ${
            menuOpen ? "bg-surface-elevated" : ""
          }`}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-purple-500 to-purple-700 font-semibold text-white ring-2 ring-purple-500/30 ring-offset-2 ring-offset-transparent">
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

          <div
            className={`min-w-0 overflow-hidden text-left transition-all duration-300 ease-in-out ${
              collapsed ? "ml-0 max-w-0 opacity-0" : "ml-3 max-w-[160px] flex-1 opacity-100"
            }`}
          >
            <div className="flex min-w-0 items-center gap-1">
              <p className="truncate text-sm font-semibold">
                {displayName}
              </p>
              {currentUser?.is_verified_admin && (
                <BadgeCheck
                  className="h-4 w-4 shrink-0 text-purple-500 [&>path:last-child]:stroke-white"
                  fill="currentColor"
                />
              )}
            </div>
            <p className="truncate text-xs text-muted">{username}</p>
          </div>

          <ChevronDown
            className={`h-4 shrink-0 text-muted transition-all duration-300 ease-in-out ${
              collapsed ? "ml-0 w-0 opacity-0" : "ml-3 w-4 opacity-100"
            } ${menuOpen ? "rotate-180" : ""}`}
          />
        </button>

        {/* Dropdown */}
        {menuOpen && (
          <div
            role="menu"
            className={`absolute bottom-0 z-50 w-64 overflow-hidden rounded-2xl border border-theme bg-surface p-2 shadow-2xl shadow-black/30 animate-in fade-in zoom-in-95 duration-150 ${
              collapsed ? "left-full ml-3" : "-left-5"
            }`}
          >
            <div className="border-b border-theme px-3 py-3">
              <p className="truncate text-sm font-semibold">{displayName}</p>
              <p className="truncate text-xs text-muted">{username}</p>
            </div>

            <div className="space-y-0.5 py-2">
              <Link
                href="/profile"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-150 hover:bg-surface-elevated"
              >
                <UserRound size={18} className="text-muted" />
                My profile
              </Link>

              <Link
                href="/settings"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-150 hover:bg-surface-elevated"
              >
                <Users size={18} className="text-muted" />
                Manage accounts
              </Link>

              <div className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-muted">
                <span className="flex items-center gap-3">
                  <UserPlus size={18} />
                  Switch account
                </span>
                <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-500">
                  Soon
                </span>
              </div>

              <Link
                href="/settings"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors duration-150 hover:bg-surface-elevated"
              >
                <Settings size={18} className="text-muted" />
                Account settings
              </Link>

              <div className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm text-muted">
                <span className="flex items-center gap-3">
                  <CircleHelp size={18} />
                  Help and support
                </span>
                <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-500">
                  Soon
                </span>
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
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-500 transition-colors duration-150 hover:bg-red-500/10 disabled:opacity-50"
              >
                <LogOut size={18} />
                {loggingOut ? "Logging out..." : "Log out"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Collapse toggle (same row and spot in both states, only slides sideways) */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className={`absolute top-7 flex h-7 w-7 items-center justify-center rounded-full border border-theme bg-surface-elevated text-muted shadow-md outline-none transition-all duration-300 ease-in-out hover:scale-110 hover:border-purple-500 hover:bg-purple-600 hover:text-white focus-visible:ring-2 focus-visible:ring-purple-500/60 ${
          collapsed ? "left-[26px]" : "left-[216px]"
        }`}
      >
        <ChevronLeft
          size={16}
          className={`transition-transform duration-300 ease-in-out ${
            collapsed ? "rotate-180" : ""
          }`}
        />
      </button>
    </aside>
  );
}