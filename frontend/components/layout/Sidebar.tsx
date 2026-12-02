
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  User,
  FileText,
  Bookmark,
  Plus,
  Users,
  ChevronLeft,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import Logo from "../ui/Logo";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
}

const navigation: NavItem[] = [
  { label: "Home", href: "/home", icon: Home },
  { label: "Communities", href: "/communities", icon: Users },
];

const personal: NavItem[] = [
  { label: "My Profile", href: "/profile", icon: User },
  { label: "My Posts", href: "/my-posts", icon: FileText },
  { label: "Saved Posts", href: "/saved", icon: Bookmark },
];

export default function Sidebar({
  collapsed,
  onToggle,
}: SidebarProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/home";

    return pathname === href || pathname.startsWith(`${href}/`);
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
          } rounded-xl py-3 text-sm font-medium transition ${
            active
              ? "bg-purple-500/10 text-purple-400"
              : "text-gray-400 hover:bg-white/5 hover:text-white"
          }`}
        >
          <Icon className="h-5 w-5 shrink-0" />

          {!collapsed && <span>{item.label}</span>}
        </Link>
      );
    });

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-white/[0.07] bg-[#110c19] py-7 transition-[width] duration-300 lg:flex ${
        collapsed ? "w-20 px-3" : "w-64 px-5"
      }`}
    >
      {/* Logo */}
      <div className="flex items-center justify-center">
        {collapsed ? (
          <span className="text-2xl font-bold text-purple-400">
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
          <p className="mb-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            Menu
          </p>
        )}

        {renderLinks(navigation)}
      </nav>

      {/* Personal navigation */}
      <nav className="mt-9 space-y-2">
        {!collapsed && (
          <p className="mb-3 px-4 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
            Personal
          </p>
        )}

        {renderLinks(personal)}
      </nav>

      {/* Account */}
      <div className="mt-auto border-t border-white/[0.07] pt-5">
        <div
          className={`mt-5 flex items-center ${
            collapsed ? "justify-center" : "gap-3 px-3"
          }`}
          title={collapsed ? "Your Account" : undefined}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-600 font-semibold text-white">
            U
          </div>

          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                Your Account
              </p>
              <p className="text-xs text-gray-500">
                Personal profile
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Collapse toggle */}
      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="absolute -right-3 top-24 flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-[#21172e] text-gray-400 shadow-lg transition hover:bg-purple-600 hover:text-white"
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