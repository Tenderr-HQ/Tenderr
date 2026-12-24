"use client";

import { RelationshipBadge } from "@/components/identity/UnityBadge";
import { toast } from "@/lib/toast";

import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { UserRound } from "lucide-react";
import CompanionControls from "@/components/companions/companion-controls";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import { getMyCompanions, getPendingCompanionRequests } from "@/lib/api/accounts";
import { getSuggestedUsers } from "@/lib/api/explore";
import type { CompanionItem, PublicUserDto } from "@/lib/api/types";

const tabs = [
  { id: "companions", label: "My companions" },
  { id: "requests", label: "Incoming requests" },
  { id: "discover", label: "Discover people" },
] as const;
type Tab = (typeof tabs)[number]["id"];
const panel = "rounded-2xl border border-theme bg-surface p-4 sm:p-5";
const button = "rounded-xl border border-theme px-3 py-2 text-sm font-semibold hover:border-purple-500 disabled:opacity-50";

export default function CompanionsPage() {
  const [tab, setTab] = useState<Tab>("companions");
  return <main className="mx-auto max-w-3xl space-y-5 pb-12 text-foreground">
    <Link href="/profile" className="text-sm text-muted hover:text-purple-500">← Back to profile</Link>
    <h1 className="text-2xl font-bold">Companions</h1>
    <nav aria-label="Companions" className="flex flex-wrap gap-2">
      {tabs.map(item => <button type="button" key={item.id} aria-pressed={tab === item.id}
        className={`${button} ${tab === item.id ? "bg-purple-500/10 text-purple-500" : ""}`}
        onClick={() => setTab(item.id)}>{item.label}</button>)}
    </nav>
    {tab === "discover"
      ? <SuggestedPeople />
      : <CompanionList key={tab} incoming={tab === "requests"} discover={() => setTab("discover")} />}
  </main>;
}

function CompanionList({ incoming, discover }: { incoming: boolean; discover: () => void }) {
  const [items, setItems] = useState<CompanionItem[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [count, setCount] = useState<number>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<{ page: number; message: string }>();
  const sequence = useRef(0);
  const blocked = useRef(false);
  const load = useCallback(async (nextPage: number) => {
    const request = ++sequence.current;
    blocked.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const data = await (incoming ? getPendingCompanionRequests(nextPage) : getMyCompanions(nextPage));
      if (request !== sequence.current) return;
      setItems(previous => nextPage === 1 ? data.results : [...new Map([...previous, ...data.results].map(item => [item.id, item])).values()]);
      setPage(nextPage);
      setCount(data.count);
      setHasMore(Boolean(data.next));
    } catch {
      if (request === sequence.current) {
        const failure = { page: nextPage, message: incoming ? "Unable to load incoming requests." : "Unable to load your companions." };
        setError(failure);
        toast.error(failure.message);
      }
    } finally {
      if (request === sequence.current) {
        blocked.current = false;
        setBusy(false);
      }
    }
  }, [incoming]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) void load(1); });
    return () => { active = false; };
  }, [load]);

  return <section className="space-y-3" aria-label={incoming ? "Incoming requests" : "My companions"}>
    {typeof count === "number" && <p className="text-sm text-muted">{count} {incoming ? (count === 1 ? "incoming request" : "incoming requests") : count === 1 ? "companion" : "companions"}</p>}
    {items.map(item => <div key={item.id} className={`${panel} space-y-3`}>
      <Peer user={item.peer} note={<>{incoming ? "Requested" : "Connected"} <RelativeTimestamp value={item.responded_at ?? item.created_at} separator /></>} />
      {incoming && <CompanionControls username={item.peer.username} relationship={item} onResolved={() => {
        setItems(previous => previous.filter(row => row.id !== item.id));
        void load(1);
      }} />}
    </div>)}
    {busy && <OrnderSpinner size={26} label={incoming ? "Loading requests" : "Loading companions"} className="text-purple-500" />}
    {error && <div className={panel}>
      <button type="button" className={button} onClick={() => { if (!blocked.current) void load(error.page); }}>Try again</button>
    </div>}
    {!busy && !error && !items.length && <div className={`${panel} space-y-3 text-sm text-muted`}>
      <p>{incoming ? "No pending requests." : "No companions yet."}</p>
      {!incoming && <button type="button" className={button} onClick={discover}>Discover people</button>}
    </div>}
    {hasMore && !error && <button type="button" className={button} disabled={busy} onClick={() => { if (!blocked.current) void load(page + 1); }}>Load more</button>}
  </section>;
}

function SuggestedPeople() {
  const [users, setUsers] = useState<PublicUserDto[]>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void getSuggestedUsers().then(data => {
      if (active) setUsers(data.users);
    }).catch(() => { if (active) { setError(true); toast.error("Unable to load suggested people."); } });
    return () => { active = false; };
  }, [attempt]);

  return <section className="space-y-3" aria-label="Suggested people">
    {!users && !error && <OrnderSpinner size={26} label="Loading suggested people" className="text-purple-500" />}
    {error && <div className={panel}>
      <button type="button" className={button} onClick={() => { setError(false); setAttempt(value => value + 1); }}>Try again</button>
    </div>}
    {users?.map(user => <div key={user.id} className={`${panel} space-y-3`}>
      <Peer user={user} />
      <CompanionControls username={user.username} relationship={user.companion_status} />
    </div>)}
    {users?.length === 0 && <p className="text-sm text-muted">No suggestions right now.</p>}
    <Link href="/explore" className="inline-block text-sm font-medium text-purple-500 hover:underline">Search for people</Link>
  </section>;
}

function Peer({ user, note }: { user: PublicUserDto; note?: React.ReactNode }) {
  if (user.is_private || user.blocked_by_me || user.has_blocked_me) {
    return <span className="text-sm text-muted">Profile not available</span>;
  }
  return <Link href={`/user/${encodeURIComponent(user.username)}`} className="flex w-fit max-w-full items-center gap-3 hover:text-purple-500">
    <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-purple-500/10 text-purple-500">
      {user.avatar_url ? (
        // eslint-disable-next-line @next/next/no-img-element -- API supplies external avatar URLs.
        <img src={user.avatar_url} alt="" className="size-full object-cover" />
      ) : <UserRound size={20} aria-hidden />}
    </span>
    <span className="min-w-0 break-words">
      <span className="flex min-w-0 items-center gap-1 font-semibold"><span className="truncate">{user.display_name || user.username}</span><RelationshipBadge person={user} /></span>
      <span className="block text-sm text-muted">@{user.username}</span>
      {note && <span className="block text-xs text-muted">{note}</span>}
    </span>
  </Link>;
}
