
"use client";

import { usePathname } from "next/navigation";
import {
  Home,
  Plus,
  Bookmark,
  Users,
  type LucideIcon,
  Compass,
  Mail,
} from "lucide-react";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

const items: NavItem[] = [
  { label: "Home", href: "/home", icon: Home },
  { label: "Explore", href: "/explore", icon: Compass },
  { label: "Create", href: "/create-post", icon: Plus },
  { label: "Saved", href: "/saved", icon: Bookmark },
  { label: "Letters", href: "/letters", icon: Mail },
  { label: "Communities", href: "/communities", icon: Users },
];

interface MobileNavProps {
  onCreatePost: () => void;
}

export default function MobileNav({ onCreatePost }: MobileNavProps) {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/home") return pathname === "/home";

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 rounded-2xl border border-theme bg-surface/85 px-2 pb-2 pt-2 text-foreground shadow-xl shadow-black/20 backdrop-blur-xl transition-colors duration-200 lg:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center justify-around">
        {items.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          const isCreate = item.label === "Create";

          const content = (
            <>
              <span
                className={`flex items-center justify-center transition-all duration-200 ${
                  isCreate
                    ? "-mt-5 h-12 w-12 rounded-2xl bg-gradient-to-br from-purple-500 to-purple-700 text-white shadow-lg shadow-purple-600/40 ring-4 ring-[var(--surface)] group-active:shadow-md"
                    : active
                      ? "h-9 w-9 rounded-xl bg-purple-500/15 ring-1 ring-inset ring-purple-500/25"
                      : "h-9 w-9 rounded-xl group-hover:bg-surface-elevated"
                }`}
              >
                <Icon
                  className={isCreate ? "h-6 w-6" : "h-5 w-5"}
                  strokeWidth={isCreate ? 2.5 : 2}
                  fill={
                    active && item.label === "Saved"
                      ? "currentColor"
                      : "none"
                  }
                />
              </span>

              <span className="truncate">{item.label}</span>
            </>
          );

          const className = `group flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1 text-[10px] font-medium outline-none transition-all duration-200 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60 ${
            active ? "text-purple-500" : "text-muted"
          }`;

          if (isCreate) {
            return (
              <button
                key={item.label}
                type="button"
                onClick={onCreatePost}
                aria-label="Create a post"
                className={className}
              >
                {content}
              </button>
            );
          }

          return (
            <a
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={className}
            >
              {content}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
