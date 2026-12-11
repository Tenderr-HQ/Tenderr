
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  FileText,
  Bookmark,
  Plus,
  Users,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  type LucideIcon,
  Settings,
  Bell,
  UserRound,
  LogOut,
  UserPlus,
  CircleHelp,
  AlertCircle,
} from "lucide-react";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";

import Logo from "../ui/Logo";
import {
  getCachedMe,
  clearCachedMe,
} from "@/lib/api/accounts";
import { logout } from "@/lib/api/auth";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

type CurrentUser = Awaited<ReturnType<typeof getCachedMe>>;

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  onCreatePost: () => void;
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

export default function Sidebar({
  collapsed,
  onToggle,
  onCreatePost,
}: SidebarProps) {
  const pathname = usePathname();

  const [currentUser, setCurrentUser] =
    useState<CurrentUser | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const accountRef = useRef<HTMLDivElement>(null);

  // Load the shared authenticated user.
  useEffect(() => {
    let mounted = true;

    const loadUser = async () => {
      try {
        const user = await getCachedMe();

        if (mounted) {
          setCurrentUser(user);
        }
      } catch (error) {
        console.error("Unable to load sidebar user:", error);
      }
    };

    loadUser();

    return () => {
      mounted = false;
    };
  }, []);

  // Close dropdown when clicking outside.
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

    return (
      pathname === href ||
      pathname.startsWith(`${href}/`)
    );
  };

  const displayName =
    currentUser?.display_name ||
    currentUser?.username ||
    "Your Account";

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

  // Logout.
  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);
    setLogoutError("");

    try {
      // Call the existing logout API.
      await logout();

      // Clear the cached authenticated user.
      clearCachedMe();

      // Clear sidebar state.
      setCurrentUser(null);
      setMenuOpen(false);

      // Force a fresh page load.
      window.location.replace("/login");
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
          className={`
            group relative flex items-center rounded-xl
            py-2.5 text-sm font-medium
            transition-all duration-200 ease-out
            focus-visible:outline-none
            focus-visible:ring-2 focus-visible:ring-purple-500/60
            ${collapsed ? "justify-center px-2" : "gap-3 px-3"}
            ${
              active
                ? "bg-purple-500/10 text-purple-400"
                : "text-muted hover:bg-surface-elevated hover:text-foreground"
            }
          `}
        >
          {active && (
            <span className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-purple-500" />
          )}

          <Icon
            size={19}
            strokeWidth={active ? 2.2 : 1.8}
            className={`
              shrink-0 transition-all duration-200
              ${
                active
                  ? "text-purple-400"
                  : "group-hover:scale-105 group-hover:text-purple-400"
              }
            `}
          />

          <span
            className={`
              overflow-hidden whitespace-nowrap
              transition-all duration-200
              ${
                collapsed
                  ? "ml-0 max-w-0 opacity-0"
                  : "max-w-[180px] opacity-100"
              }
            `}
          >
            {item.label}
          </span>

          {active && !collapsed && (
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-purple-400" />
          )}
        </Link>
      );
    });

  return (
    <aside
      className={`
        fixed inset-y-0 left-0 z-40 hidden lg:flex
        flex-col border-r border-theme
        bg-surface/95 text-foreground backdrop-blur-xl
        transition-[width] duration-300 ease-in-out
        ${collapsed ? "w-20 px-3" : "w-64 px-5"}
      `}
    >
      {/* Header */}
      <div
        className={`
          relative flex h-[68px] shrink-0 items-center
          border-b border-theme
          transition-all duration-300
          ${collapsed ? "justify-center" : "justify-between"}
        `}
      >
        {!collapsed && (
          <div className="min-w-0">
            <Logo size="medium" />
          </div>
        )}

        {collapsed && (
          <div className="absolute left-[-10px] top-1/2 -translate-y-1/2">
            <Logo size="compact" showName={false} />
          </div>
        )}

        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="
            flex h-8 w-8 shrink-0 items-center justify-center
            rounded-lg text-muted transition-all duration-200
            hover:bg-purple-500/10 hover:text-purple-400
            focus-visible:outline-none focus-visible:ring-2
            focus-visible:ring-purple-500/60
          "
        >
          {collapsed ? (
            <PanelLeftOpen size={19} strokeWidth={1.8} />
          ) : (
            <PanelLeftClose size={19} strokeWidth={1.8} />
          )}
        </button>
      </div>

      {/* Create Post */}
      <button
        type="button"
        onClick={onCreatePost}
        title={collapsed ? "Create a post" : undefined}
        className={`
          group mt-6 flex h-11 w-full shrink-0 items-center
          justify-center overflow-hidden rounded-xl
          bg-gradient-to-r from-purple-600 to-violet-600
          text-sm font-semibold text-white
          shadow-lg shadow-purple-900/20
          transition-all duration-200
          hover:-translate-y-0.5 hover:shadow-xl
          hover:shadow-purple-900/30
          active:translate-y-0
          ${collapsed ? "px-2" : "px-4"}
        `}
      >
        <Plus size={19} strokeWidth={2.2} className="shrink-0" />

        <span
          className={`
            overflow-hidden whitespace-nowrap transition-all duration-200
            ${
              collapsed
                ? "ml-0 max-w-0 opacity-0"
                : "ml-2 max-w-[140px] opacity-100"
            }
          `}
        >
          Create a post
        </span>
      </button>

      {/* Main Navigation */}
      <nav className="mt-7 space-y-1">
        {!collapsed && (
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.15em] text-muted/60">
            Menu
          </p>
        )}

        {collapsed && (
          <div className="mx-2 mb-3 border-t border-theme" />
        )}

        {renderLinks(navigation)}
      </nav>

      {/* Personal Navigation */}
      <nav className="mt-7 space-y-1">
        {!collapsed && (
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.15em] text-muted/60">
            Personal
          </p>
        )}

        {collapsed && (
          <div className="mx-2 mb-3 border-t border-theme" />
        )}

        {renderLinks(personal)}
      </nav>

      {/* Account Section */}
      <div
        ref={accountRef}
        className="relative mt-auto shrink-0 border-t border-theme pt-4 pb-1"
      >
        <button
          type="button"
          onClick={() => {
            setMenuOpen((previous) => !previous);
            setLogoutError("");
          }}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          title={collapsed ? `${displayName} — Account menu` : undefined}
          className={`
            flex w-full min-w-0 items-center rounded-xl
            p-2 transition-all duration-200
            hover:bg-surface-elevated
            ${collapsed ? "justify-center" : "gap-3"}
            ${menuOpen ? "bg-surface-elevated" : ""}
          `}
        >
          <div
            className="
              flex h-10 w-10 shrink-0 items-center justify-center
              overflow-hidden rounded-full
              bg-gradient-to-br from-purple-500 to-violet-700
              text-sm font-bold text-white
              ring-2 ring-purple-500/20
            "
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
          </div>

          <div
            className={`
              min-w-0 flex-1 overflow-hidden text-left
              transition-all duration-200
              ${
                collapsed
                  ? "hidden max-w-0 opacity-0"
                  : "max-w-[160px] opacity-100"
              }
            `}
          >
            <div className="flex min-w-0 items-center gap-1">
              <p className="truncate text-sm font-semibold">
                {displayName}
              </p>

              {currentUser?.is_verified_admin && (
                <VerifiedAdminBadge size={16} />
              )}
            </div>

            <p className="mt-0.5 truncate text-xs text-muted">
              {username}
            </p>
          </div>

          {!collapsed && (
            <ChevronDown
              size={16}
              className={`
                shrink-0 text-muted transition-transform duration-200
                ${menuOpen ? "rotate-180" : ""}
              `}
            />
          )}
        </button>

        {/* Account Dropdown */}
        {menuOpen && (
          <div
            role="menu"
            className={`
              absolute bottom-0 z-50 w-64
              overflow-hidden rounded-2xl
              border border-theme bg-surface p-2
              shadow-2xl shadow-black/30
              animate-in fade-in zoom-in-95 duration-150
              ${collapsed ? "left-full ml-3" : "left-0"}
            `}
          >
            <div className="border-b border-theme px-3 py-3">
              <p className="truncate text-sm font-semibold">
                {displayName}
              </p>
              <p className="truncate text-xs text-muted">
                {username}
              </p>
            </div>

            <div className="space-y-0.5 py-2">
              <Link
                href="/profile"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="
                  flex items-center gap-3 rounded-lg
                  px-3 py-2.5 text-sm
                  transition-colors hover:bg-surface-elevated
                "
              >
                <UserRound size={17} className="text-muted" />
                My profile
              </Link>

              <Link
                href="/settings"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="
                  flex items-center gap-3 rounded-lg
                  px-3 py-2.5 text-sm
                  transition-colors hover:bg-surface-elevated
                "
              >
                <Users size={17} className="text-muted" />
                Manage accounts
              </Link>

              <div className="
                flex items-center justify-between rounded-lg
                px-3 py-2.5 text-sm text-muted
              ">
                <span className="flex items-center gap-3">
                  <UserPlus size={17} />
                  Switch account
                </span>

                <span className="
                  rounded-full bg-purple-500/10
                  px-2 py-0.5 text-[10px]
                  font-medium text-purple-400
                ">
                  Soon
                </span>
              </div>

              <div className="
                flex items-center justify-between rounded-lg
                px-3 py-2.5 text-sm text-muted
              ">
                <span className="flex items-center gap-3">
                  <CircleHelp size={17} />
                  Help and support
                </span>

                <span className="
                  rounded-full bg-purple-500/10
                  px-2 py-0.5 text-[10px]
                  font-medium text-purple-400
                ">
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
                className="
                  flex w-full items-center gap-3 rounded-lg
                  px-3 py-2.5 text-sm font-medium
                  text-red-500 transition-colors
                  hover:bg-red-500/10 disabled:opacity-50
                "
              >
                <LogOut size={17} />
                {loggingOut ? "Logging out..." : "Log out"}
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
