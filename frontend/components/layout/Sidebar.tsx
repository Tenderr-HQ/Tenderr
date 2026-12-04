
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  FileText,
  Bookmark,
  Plus,
  Users,
  ChevronLeft,
  ChevronRight,
  BadgeCheck,
  type LucideIcon,
  Settings,
  Bell,
} from "lucide-react";

import Logo from "../ui/Logo";
import { getMe } from "@/lib/api/accounts";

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

export default function Sidebar({
  collapsed,
  onToggle,
}: SidebarProps) {
  const pathname = usePathname();

  const [currentUser, setCurrentUser] =
    useState<CurrentUser | null>(null);

  useEffect(() => {
    let mounted = true;

    const loadUser = async () => {
      try {
        const user = await getMe();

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

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/home";

    return pathname === href || pathname.startsWith(`${href}/`);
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
          } rounded-xl py-3 text-sm font-medium transition ${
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
      className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-theme bg-surface py-7 transition-[width] duration-300 lg:flex ${
        collapsed ? "w-20 px-3" : "w-64 px-5"
      }`}
    >
      {/* Logo */}
      <div className="flex items-center justify-center">
        {collapsed ? (
          <span className="text-2xl font-bold text-purple-500">
            T
          </span>
        ) : (
          <Logo size="medium" />
        )}
      </div>

      {/* Create post */}
      <Link
        href="/create-post"
        title={collapsed ? "Create a post" : undefined}
        className={`mt-10 flex items-center justify-center rounded-xl bg-purple-600 py-3 text-sm font-semibold text-white transition hover:bg-purple-500 ${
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

      {/* Account */}
      <div className="mt-auto border-t border-theme pt-5">
        <Link
          href="/profile"
          title={
            collapsed
              ? `${displayName} (${username})`
              : undefined
          }
          className={`mt-5 flex min-w-0 items-center rounded-xl py-2 transition hover:bg-surface-elevated ${
            collapsed ? "justify-center" : "gap-3 px-2"
          }`}
        >
          {/* Avatar */}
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
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1">
                <p className="truncate text-sm font-semibold text-foreground">
                  {displayName}
                </p>

                {currentUser?.is_verified_admin && (
                  <BadgeCheck
                    className="h-4 w-4 shrink-0 text-purple-500"
                    fill="currentColor"
                  />
                )}
              </div>

              <p className="truncate text-xs text-muted">
                {username}
              </p>
            </div>
          )}
        </Link>
      </div>

      {/* Collapse toggle */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="absolute -right-3 top-24 flex h-7 w-7 items-center justify-center rounded-full border border-theme bg-surface-elevated text-muted shadow-lg transition hover:bg-purple-600 hover:text-white"
      >
        {collapsed ? (
          <ChevronRight size={16} />
        ) : (
          <ChevronLeft size={16} />
        )}
      </button>
    </aside>
  );
}