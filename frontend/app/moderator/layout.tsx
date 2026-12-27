"use client";

import { useDialogFocus } from "@/hooks/useDialogFocus";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, Flag, LayoutDashboard, LogOut, Menu, ShieldCheck, X } from "lucide-react";
import { getCachedMe } from "@/lib/api/accounts";
import { getFlagQueue, getReportQueue } from "@/lib/api/moderation";
import { toast } from "@/lib/toast";
import { logout } from "@/lib/api/auth";
import type { MeDto } from "@/lib/api/types";

export default function ModeratorLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<MeDto | null>(null);
  const [failed, setFailed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const drawer = useDialogFocus<HTMLDivElement>(mobileOpen);
  const [counts, setCounts] = useState({ flags: 0, reports: 0 });

  useEffect(() => {
    let active = true;
    getCachedMe().then((me) => {
      if (!active) return;
      if (!me.is_staff) router.replace("/home");
      else if (!me.is_email_verified) router.replace("/verify-email");
      else { setUser(me); setChecking(false); }
    }).catch((error: { status?: number; response?: { status?: number } }) => {
      if (!active) return;
      const status = error.status ?? error.response?.status;
      if (status === 403) router.replace("/home");
      else if (status !== 401) {
        toast.error("Unable to check moderator access. Please try again.");
        setFailed(true);
      }
    });
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    if (!user) return;
    // Queue screens already fetch both lists. Reuse their counts.
    if (pathname.startsWith("/moderator/queue")) {
      const receive = (event: Event) => setCounts((event as CustomEvent<typeof counts>).detail);
      window.addEventListener("moderation:queue-counts", receive);
      return () => window.removeEventListener("moderation:queue-counts", receive);
    }
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const [flags, reports] = await Promise.all([getFlagQueue(), getReportQueue()]);
        if (active) setCounts({ flags: flags.count, reports: reports.count });
      } catch { /* Queue pages display the actionable API errors. */ }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 300_000);
    window.addEventListener("moderation:refresh-counts", refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("moderation:refresh-counts", refresh); };
  }, [user, pathname]);

  async function handleLogout() {
    try { await logout(); } catch { toast.error("Unable to log out. Please try again."); }
  }

  if (failed) return <button onClick={() => location.reload()}>Try again</button>;
  if (checking || !user) return <div className="grid min-h-screen place-items-center bg-[#f5f6fa] text-sm text-slate-500 dark:bg-[#0c1018] dark:text-slate-400">Checking moderator access…</div>;

  const nav = <>
    <Link onClick={() => setMobileOpen(false)} href="/moderator/queue/" className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold ${pathname === "/moderator/queue" ? "bg-violet-500/10 text-violet-600 dark:text-violet-300" : "text-slate-600 hover:bg-slate-500/10 dark:text-slate-300"}`}><LayoutDashboard size={18}/> Dashboard</Link>
    <Link onClick={() => setMobileOpen(false)} href="/moderator/queue/flags/" className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold ${pathname.includes("flags") ? "bg-violet-500/10 text-violet-600 dark:text-violet-300" : "text-slate-600 hover:bg-slate-500/10 dark:text-slate-300"}`}><Flag size={18}/> Flags <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{counts.flags}</span></Link>
    <Link onClick={() => setMobileOpen(false)} href="/moderator/queue/reports/" className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold ${pathname.includes("reports") ? "bg-violet-500/10 text-violet-600 dark:text-violet-300" : "text-slate-600 hover:bg-slate-500/10 dark:text-slate-300"}`}><ShieldCheck size={18}/> Reports <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{counts.reports}</span></Link>
    <div className="my-2 border-t border-slate-200 dark:border-slate-800"/>
    <Link href="/home" className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-500/10 dark:text-slate-300"><ArrowLeft size={18}/> Back to app</Link>
  </>;

  return <div className="min-h-screen bg-[#f5f6fa] text-slate-900 dark:bg-[#0c1018] dark:text-slate-100">
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 overflow-y-auto border-r border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111722] lg:block">
      <div className="flex items-center gap-3 border-b border-slate-200 pb-5 dark:border-slate-800"><ShieldCheck className="text-violet-600"/><div><div className="font-bold tracking-tight">Ornder</div><div className="text-[10px] font-bold tracking-[.18em] text-violet-600">MODERATION CONSOLE</div></div></div>
      <nav className="mt-6 space-y-1">{nav}</nav>
    </aside>
    <div className="lg:pl-64">
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-[#111722]/90 sm:px-7">
        <button onClick={() => setMobileOpen(true)} className="rounded-lg p-2 hover:bg-slate-500/10 lg:hidden" aria-label="Open navigation"><Menu size={20}/></button>
        <div className="hidden text-xs font-bold tracking-[.2em] text-violet-600 sm:block">MODERATION CONSOLE</div>
        <div className="ml-auto flex min-w-0 items-center gap-3"><div className="min-w-0 truncate text-right"><div className="truncate text-sm font-semibold">{user.display_name || user.full_name || user.username}</div><div className="text-xs text-slate-500">Staff moderator</div></div><button onClick={() => void handleLogout()} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-500/10 dark:text-slate-300" aria-label="Log out"><LogOut size={16}/><span className="hidden sm:inline">Log out</span></button></div>
      </header>
      <main className="mx-auto w-full max-w-7xl p-4 sm:p-7">{children}</main>
    </div>
    {mobileOpen && <div ref={drawer} role="dialog" aria-modal="true" aria-label="Moderator navigation" tabIndex={-1} onKeyDown={event => { if (event.key === "Escape") setMobileOpen(false); }} className="fixed inset-0 z-50 lg:hidden"><button className="absolute inset-0 bg-black/50" aria-label="Close navigation" onClick={() => setMobileOpen(false)}/><aside className="relative h-full w-[min(19rem,85vw)] overflow-y-auto bg-white p-5 dark:bg-[#111722]"><div className="mb-5 flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800"><div className="font-bold">Ornder <span className="ml-1 text-[10px] text-violet-600">MODERATION</span></div><button onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={20}/></button></div><nav className="space-y-1">{nav}</nav></aside></div>}
  </div>;
}
