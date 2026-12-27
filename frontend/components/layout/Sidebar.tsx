
"use client";

import { useUnreadNotifications } from "@/lib/hooks/useUnreadNotifications";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bookmark,
  FileText,
  Home,
  Mail,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Users,
} from "lucide-react";
import Logo from "../ui/Logo";
import AccountMenu from "./AccountMenu";
import "./sidebar.css";

const mainLinks = [
  { label: "Home", href: "/home", icon: Home },
  { label: "Communities", href: "/communities", icon: Users },
];

const personalLinks = [
  { label: "My posts", href: "/my-posts", icon: FileText },
  { label: "Saved posts", href: "/saved", icon: Bookmark },
  { label: "Notifications", href: "/notifications", icon: Bell },
  { label: "Letters", href: "/letters", icon: Mail },
];

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  onCreatePost: () => void;
}

export default function Sidebar({
  collapsed,
  onToggle,
  onCreatePost,
}: SidebarProps) {
  const { unreadCount } = useUnreadNotifications();
  const pathname = usePathname();
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  function renderLinks(links: typeof mainLinks) {
    return links.map(({ href, label, icon: Icon }) => {
      const badge = href === "/notifications" ? unreadCount : null;
      const active = pathname === href || pathname.startsWith(`${href}/`);

      return (
        <Link
          key={href}
          href={href}
          aria-current={active ? "page" : undefined}
          aria-label={
            badge
              ? label + ", " + badge + " unread"
              : collapsed
                ? label
                : undefined
          }
          title={collapsed ? label : undefined}
          className={`ornder-sidebar-item relative flex min-h-11 min-w-0 flex-1 items-center rounded-xl text-sm ${
            collapsed ? "justify-center" : "gap-3 px-3"
          } ${active ? "font-semibold" : "font-medium"}`}
        >
          <Icon
            size={19}
            strokeWidth={active ? 2.15 : 1.75}
            aria-hidden
            className="shrink-0"
          />

          {!collapsed && <span>{label}</span>}

          {!!badge && (
            <span
              className={`rounded-full bg-purple-600 px-1.5 text-[10px] font-bold leading-4 text-white ${
                collapsed ? "absolute right-0 top-0" : "ml-auto"
              }`}
            >
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </Link>
      );
    });
  }

  return (
    <aside
      className={`ornder-sidebar-frame fixed inset-y-3 left-2 z-40 hidden min-h-0 flex-col rounded-[1.4rem] text-foreground transition-[width] duration-200 lg:flex ${
        collapsed ? "w-16 px-2" : "w-[15rem] px-3.5"
      }`}
    >
      <div
        className={`flex shrink-0 py-3 ${
          collapsed
            ? "flex-col items-center gap-1.5"
            : "items-center justify-between gap-2 px-1"
        }`}
      >
        <div
          className={
            collapsed
              ? "[&>a]:size-9 [&>a]:justify-center"
              : "min-w-0"
          }
        >
          <Logo
            size={collapsed ? "compact" : "small"}
            showName={!collapsed}
          />
        </div>

        <button
          type="button"
          onClick={onToggle}
          aria-label={toggleLabel}
          title={toggleLabel}
          className="ornder-sidebar-item grid size-9 shrink-0 place-items-center rounded-lg"
        >
          <ToggleIcon size={18} aria-hidden />
        </button>
      </div>

      <button
        type="button"
        onClick={onCreatePost}
        aria-label="Create a post"
        title={collapsed ? "Create a post" : undefined}
        className="ornder-sidebar-cta flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl text-sm font-semibold"
      >
        <Plus size={19} aria-hidden />
        {!collapsed && "Create a post"}
      </button>

      <div
        tabIndex={collapsed ? 0 : undefined}
        className={`min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-0.5 py-3 ${
          collapsed
            ? "overscroll-y-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            : ""
        }`}
      >
        <nav
          aria-label="Main navigation"
          className="space-y-0.5"
        >
          {renderLinks(mainLinks)}
        </nav>

        <nav
          aria-label="Personal navigation"
          className="mt-3 space-y-0.5 border-t border-theme pt-3"
        >
          {renderLinks(personalLinks)}
        </nav>
      </div>

      <div className="shrink-0 border-t border-theme py-3">
        <AccountMenu collapsed={collapsed} />
      </div>
    </aside>
  );
}
