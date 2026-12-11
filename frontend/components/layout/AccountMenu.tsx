"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, CircleHelp, LogOut, Settings, UserRound } from "lucide-react";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";
import { clearCachedMe, getCachedMe } from "@/lib/api/accounts";
import { logout } from "@/lib/api/auth";


type User = Awaited<ReturnType<typeof getCachedMe>>;

const destinations = [
  { href: "/profile", label: "My profile", icon: UserRound },
  { href: "/settings", label: "Account settings", icon: Settings },
  { href: "/help", label: "Help and support", icon: CircleHelp },
];

export default function AccountMenu({ collapsed }: { collapsed: boolean }) {
  const [user, setUser] = useState<User>();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    let active = true;
    void getCachedMe().then(user => {
      if (active) setUser(user);
    }).catch(error => console.error("Unable to load navigation account:", error));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const name = user?.display_name || user?.username || "Your account";
  const username = user?.username ? `@${user.username}` : undefined;
  const initials = user ? name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase() : "";

  async function signOut() {
    if (loggingOut) return;
    setLoggingOut(true);
    setError("");
    try {
      await logout();
      clearCachedMe();
      window.location.replace("/login");
    } catch {
      setError("Unable to log out. Please try again.");
      setLoggingOut(false);
    }
  }

  return (
    <div ref={root} className="relative min-w-0">
      <button
        ref={trigger}
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => { setError(""); setOpen(value => !value); }}
        className={`ornder-sidebar-item flex min-h-11 items-center rounded-xl ${collapsed ? "mx-auto justify-center p-1" : "w-full min-w-0 gap-2.5 border border-theme p-2 text-left"} ${open ? "bg-surface-elevated" : ""}`}
      >
        <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-linear-to-br from-violet-500 to-purple-700 text-xs font-bold text-white">
          {user?.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- Account avatars are served by the API.
            <img src={user.avatar_url} alt="" className="size-full object-cover" />
          ) : initials || <UserRound size={17} aria-hidden />}
        </span>
        {!collapsed && <>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1 text-sm font-semibold text-foreground">
              <span className="truncate">{name}</span>
              {user?.is_verified_admin && <VerifiedAdminBadge size={14} />}
            </span>
            {username && <span className="block truncate text-xs text-muted">{username}</span>}
          </span>
          <ChevronDown size={15} aria-hidden className={`shrink-0 ${open ? "rotate-180" : ""}`} />
        </>}
      </button>

      {open && (
        <section
          id={menuId}
          aria-label="Account actions"
          className={`ornder-sidebar-frame absolute z-50 max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-2 ${collapsed ? "bottom-0 left-full ml-3 w-56" : "bottom-full left-0 mb-2 w-full"}`}
        >
          <div className="border-b border-theme px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-foreground">{name}</p>
            {username && <p className="truncate text-xs text-muted">{username}</p>}
          </div>
          <div className="space-y-0.5 py-1.5">
            {destinations.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} onClick={() => setOpen(false)} className={`ornder-sidebar-item flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-sm`}>
                <Icon size={16} aria-hidden />
                {label}
              </Link>
            ))}
          </div>
          {error && <p role="alert" className="px-3 pb-2 text-xs text-red-500">{error}</p>}
          <button type="button" onClick={() => void signOut()} disabled={loggingOut} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-red-500 hover:bg-red-500/10 disabled:opacity-60">
            <LogOut size={16} aria-hidden />
            {loggingOut ? "Logging out…" : "Log out"}
          </button>
        </section>
      )}
    </div>
  );
}
