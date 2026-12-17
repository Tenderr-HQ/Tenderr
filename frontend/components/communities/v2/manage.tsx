"use client";

import { RelationshipBadge } from "@/components/identity/UnityBadge";
import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

import { toast } from "@/lib/toast";

import { createContext, useContext, useRef, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { TriangleAlert, MoreHorizontal, UserRound } from "lucide-react";
import {
  assignCommunityAdmin, assignCommunityModerator, getCommunityAnalytics, getCommunityMembers, getNextCommunityPage,
  getUserWarnings, removeCommunityMember, removeCommunityModerator, suspendCommunityMember, unsuspendCommunityMember, warnCommunityMember,
} from "@/lib/api/communities-v2";
import type { CommunityAnalytics, CommunityMembership } from "@/lib/api/communities-v2";
import { useCommunity } from "./community-detail";
import { button, ConfirmAction, Feedback, input, Loading, panel, safeUrl, usePaged, useRequest, warningRule } from "./shared";

export function ManageLayout({ children }: { children: React.ReactNode }) {
  const { slug } = useParams<{ slug: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const result = useCommunity(slug);
  const communityPath = `/communities/${slug}`;
  const base = `${communityPath}/manage`;
  useEffect(() => {
    if (result.data && (result.data.viewer_role !== "admin" || result.data.viewer_is_suspended)) router.replace(communityPath);
  }, [communityPath, result.data, router]);
  if (result.error) return <div className="space-y-3"><Link className={button} href={communityPath}>Back to community</Link><Feedback error={result.error} retry={result.refresh} /></div>;
  if (result.data?.viewer_role !== "admin" || result.data.viewer_is_suspended) return <Loading />;
  const tabs = [
    { label: "Overview", href: base },
    { label: "Members", href: `${base}/members` },
    { label: "Moderators", href: `${base}/moderators` },
  ];
  return <main className="mx-auto max-w-6xl space-y-5 pb-12 text-foreground">
    <Link className="text-sm text-muted hover:text-purple-500" href={communityPath}>← {result.data.name}</Link>
    <h1 className="text-2xl font-bold">Manage {result.data.name}</h1>
    <div className="grid gap-5 md:grid-cols-[10rem_minmax(0,1fr)]">
      <nav className="flex flex-wrap gap-2 self-start md:flex-col" aria-label="Management">
        {tabs.map(tab => {
          const current = pathname === tab.href || (tab.href === base && pathname === base + "/analytics");
          return <Link className={`${button} justify-start ${current ? "bg-purple-500/10 text-purple-500" : ""}`} key={tab.href} href={tab.href} aria-current={current ? "page" : undefined}>{tab.label}</Link>;
        })}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  </main>;
}

function useAnalytics(slug: string) {
  const load = useCallback(() => getCommunityAnalytics(slug), [slug]);
  return useRequest(load, "Community analytics are currently unavailable.");
}

const stats: { key: keyof CommunityAnalytics; label: string; capacity?: number; color?: string }[] = [
  { key: "member_count", label: "Members" },
  { key: "moderator_count", label: "Moderators", capacity: 10 },
  { key: "admin_count", label: "Admins", capacity: 5 },
  { key: "pending_posts", label: "Pending posts", color: "text-amber-600 dark:text-amber-400" },
  { key: "approved_posts", label: "Approved posts", color: "text-green-600 dark:text-green-400" },
  { key: "rejected_posts", label: "Rejected posts", color: "text-red-500" },
  { key: "suspended_members", label: "Suspended members", color: "text-purple-500" },
];

export function ManageOverview({ slug }: { slug: string }) {
  const result = useAnalytics(slug);
  const data = result.data;
  return <section className="space-y-4">
    <h2 className="text-xl font-bold">Overview</h2>
    {result.error && <Feedback error={result.error} retry={result.refresh} />}
    {!data && !result.error && <Loading />}
    {data && <dl className="grid grid-cols-2 gap-3 xl:grid-cols-3">
      {stats.map(({ key, label, capacity, color }) => {
        const value = data[key];
        if (typeof value !== "number") return <div className={panel} key={key}><dt>{label}</dt><dd className="mt-2 text-sm text-muted">Unavailable</dd></div>;
        return <div className={panel} key={key}>
          <dt className="text-sm text-muted">{label}</dt>
          <dd className={`mt-2 text-2xl font-bold ${color ?? ""}`}>{value.toLocaleString()}{capacity && <span className="ml-1 text-sm font-normal text-muted">/ {capacity}</span>}</dd>
          {capacity && <progress className="mt-2 w-full accent-purple-600" aria-label={`${label} capacity`} value={value} max={capacity} />}
        </div>;
      })}
    </dl>}
  </section>;
}

const Capacity = createContext<CommunityAnalytics | undefined>(undefined);

type MemberAction = "Issue warning" | "Assign moderator" | "Remove moderator role" | "Assign admin" | "Suspend" | "Unsuspend" | "Remove member";
const actionSuccess: Record<MemberAction, string> = {
  "Issue warning": "Member warned.",
  "Assign moderator": "Moderator assigned.",
  "Remove moderator role": "Moderator role removed.",
  "Assign admin": "Administrator assigned.",
  Suspend: "Member suspended.",
  Unsuspend: "Suspension lifted.",
  "Remove member": "Member removed.",
};


function useCapacity() {
  const metrics = useContext(Capacity);
  return (action: MemberAction) => {
    if (action === "Assign moderator") return !metrics || metrics.moderator_count >= 10;
    if (action === "Assign admin") return !metrics || metrics.admin_count >= 5;
    return false;
  };
}

function memberActions(member: CommunityMembership): MemberAction[] {
  if (member.role === "admin") return [];
  return [
    "Issue warning",
    member.role === "member" ? "Assign moderator" : "Remove moderator role",
    "Assign admin",
    member.is_suspended ? "Unsuspend" : "Suspend",
    "Remove member",
  ];
}

async function loadEntireRoster(slug: string) {
  let page = await getCommunityMembers(slug);
  const members = [...page.results];
  while (page.next) {
    page = await getNextCommunityPage<CommunityMembership>(page.next, `communities/${slug}/manage/members/`);
    members.push(...page.results);
  }
  return [...new Map(members.map(member => [member.id, member])).values()];
}

export function ManageMembers({ slug, moderators = false }: { slug: string; moderators?: boolean }) {
  const analytics = useAnalytics(slug);
  const [selected, setSelected] = useState<CommunityMembership>();
  const [action, setAction] = useState<{ title: MemberAction; member: CommunityMembership }>();
  const onAction = (title: MemberAction, member: CommunityMembership) => {
    setAction({ title, member });
  };
  const [revision, setRevision] = useState(0);
  return <section className="space-y-4">
    <h2 className="text-xl font-bold">{moderators ? "Moderators" : "Members"}</h2>
    {analytics.error && <Feedback error={analytics.error} retry={analytics.refresh} />}
    {analytics.data && <p className="text-sm text-muted">{analytics.data.moderator_count} / 10 moderators | {analytics.data.admin_count} / 5 admins</p>}
    <Capacity.Provider value={analytics.data}>
      {moderators ? <ModeratorRoster key={revision} slug={slug} select={setSelected} onAction={onAction} /> :
        <MemberRoster key={revision} slug={slug} select={setSelected} onAction={onAction} />}
    {selected && <MemberDetails key={selected.id} slug={slug} member={selected} close={() => setSelected(undefined)} onAction={onAction} />}
    </Capacity.Provider>
    {action && <ConfirmAction title={action.title} reason={action.title === "Issue warning" || action.title === "Suspend"} duration={action.title === "Suspend"}
      description={action.title === "Issue warning" ? warningRule : <>Apply this change to @{action.member.user.username} <RelationshipBadge username={action.member.user.username} size={14} />?</>}
      notFound="Member not found." close={() => setAction(undefined)}
      run={async (reason, days) => {
        const id = action.member.user.id;
        switch (action.title) {
          case "Issue warning": {
            const result = await warnCommunityMember(slug, id, reason);
            if (typeof result.warning_count !== "number" || typeof result.is_suspended !== "boolean") throw new Error("Warning was not confirmed.");
            break;
          }
          case "Assign moderator": {
            const result = await assignCommunityModerator(slug, id);
            if (result.user?.id !== id || result.role !== "moderator") throw new Error("Role change was not confirmed.");
            break;
          }
          case "Remove moderator role": await removeCommunityModerator(slug, id); break;
          case "Assign admin": {
            const result = await assignCommunityAdmin(slug, id);
            if (result.user?.id !== id || result.role !== "admin") throw new Error("Role change was not confirmed.");
            break;
          }
          case "Suspend": await suspendCommunityMember(slug, id, days, reason); break;
          case "Unsuspend": await unsuspendCommunityMember(slug, id); break;
          case "Remove member": await removeCommunityMember(slug, id); break;
        }
        toast.success(actionSuccess[action.title]);
        setSelected(undefined);
        analytics.refresh();
        setRevision(value => value + 1);
      }} />}
  </section>;
}

type RosterCallbacks = {
  select: (member: CommunityMembership) => void;
  onAction: (title: MemberAction, member: CommunityMembership) => void;
};

function MemberRoster({ slug, select, onAction }: RosterCallbacks & { slug: string }) {
  const load = useCallback(() => getCommunityMembers(slug), [slug]);
  const page = usePaged(load, "communities/" + slug + "/manage/members/", "The member roster is currently unavailable.");
  return <>
      {page.error && <Feedback error={page.error} retry={page.refresh} />}
      {!page.error && !page.data && <Loading />}
      {page.data && <Roster rows={page.rows} select={select} onAction={onAction} />}
      {page.next && <button className={button} disabled={page.busy} onClick={() => void page.more()}>{page.busy ? "Loading…" : "Load more members"}</button>}
    </>;
}

function ModeratorRoster({ slug, select, onAction }: RosterCallbacks & { slug: string }) {
  const load = useCallback(() => loadEntireRoster(slug), [slug]);
  const roster = useRequest(load, "The moderator roster is currently unavailable.");
  const atCapacity = useCapacity();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const search = query.toLowerCase().trim();
  const results = roster.data?.filter(member => member.role === "member" &&
    `${member.user.username} ${member.user.display_name}`.toLowerCase().includes(search)) ?? [];
  return <>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button className={button} disabled={!roster.data || atCapacity("Assign moderator")} aria-expanded={searching} onClick={() => setSearching(value => !value)}>Assign moderator</button>
    </div>
    {searching && <div className={`${panel} space-y-2`}>
      <label className="block text-sm font-medium">Search community members<input autoFocus className={`${input} mt-2`} value={query} onChange={event => setQuery(event.target.value)} /></label>
      <ul className="max-h-60 space-y-2 overflow-y-auto">{results.map(member => <li key={member.id}>
        <button className={button} onClick={() => onAction("Assign moderator", member)}>{member.user.display_name} <RelationshipBadge username={member.user.username} /> (@{member.user.username})</button>
      </li>)}</ul>
      {results.length === 0 && <p className="text-sm text-muted">No matching members.</p>}
    </div>}
    {roster.error && <Feedback error={roster.error} retry={roster.refresh} />}
    {!roster.data && !roster.error && <Loading />}
    {roster.data && <Roster rows={roster.data.filter(member => member.role === "moderator")} select={select} onAction={onAction} />}
  </>;
}

function MemberAvatar({ member }: { member: CommunityMembership }) {
  const url = safeUrl(member.user.avatar_url);
  return <span className="inline-grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-purple-500/10 text-purple-500">
    {url ? (
      // eslint-disable-next-line @next/next/no-img-element -- API supplies member avatar URLs.
      <img src={url} alt="" className="size-full object-cover" />
    ) : <UserRound size={18} />}
  </span>;
}

function Roster({ rows, select, onAction }: RosterCallbacks & { rows: CommunityMembership[] }) {
  const atCapacity = useCapacity();
  if (!rows.length) return <p className={`${panel} text-muted`}>No members to show.</p>;
  return <ul className="space-y-2">
    {rows.map(member => {
      const actions = memberActions(member);
      return <li key={member.id} className={`${panel} grid gap-3 2xl:grid-cols-[minmax(0,1.5fr)_1fr_auto]`}>
        <button className="flex min-w-0 items-center gap-3 text-left hover:text-purple-500" onClick={() => select(member)}><MemberAvatar member={member} /><span className="min-w-0 break-words"><span className="block font-semibold">{member.user.display_name} <RelationshipBadge username={member.user.username} /></span><span className="text-sm text-muted">@{member.user.username}</span></span></button>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-full bg-purple-500/10 px-2 py-1 capitalize text-purple-500">{member.role}</span>
          <span className="text-muted">Joined <RelativeTimestamp value={member.joined_at} /></span>
          <span className={member.warning_count ? "text-amber-600 dark:text-amber-400" : "text-muted"}>{member.warning_count > 0 && <TriangleAlert className="mr-1 inline" size={14} />}{member.warning_count} {member.warning_count === 1 ? "warning" : "warnings"}</span>
          <span className={member.is_suspended ? "text-purple-500" : "text-muted"}>{member.is_suspended ? "Suspended" : "Active"}{member.is_suspended && member.suspended_until && ` until ${new Date(member.suspended_until).toLocaleDateString()}`}</span>
        </div>
        {actions.length > 0 && <details className="relative self-start">
          <summary className={`${button} cursor-pointer list-none`} aria-label={`Actions for ${member.user.username}`}><MoreHorizontal size={18} /></summary>
          <div className="z-10 mt-2 grid min-w-44 gap-1 rounded-xl border border-theme bg-surface p-2 shadow-lg lg:absolute lg:right-0">
            {actions.map(action => <button className={button} disabled={atCapacity(action)} key={action} onClick={() => onAction(action, member)}>{action}</button>)}
          </div>
        </details>}
      </li>;
    })}
  </ul>;
}

function MemberDetails({ slug, member, close, onAction }: RosterCallbacksWithoutSelect & { slug: string; member: CommunityMembership; close: () => void }) {
  const atCapacity = useCapacity();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  const userId = member.user.id;
  const load = useCallback(() => getUserWarnings(slug, userId), [slug, userId]);
  const warnings = usePaged(load, `communities/${slug}/manage/members/${userId}/warnings/`, "Warning history is currently unavailable.");
  const [openedAt] = useState(Date.now);
  const remaining = member.suspended_until ? Math.max(0, Math.ceil((Date.parse(member.suspended_until) - openedAt) / 86_400_000)) : null;
  return <dialog ref={dialog} onCancel={close} className={panel + " m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg space-y-4 overflow-auto break-words text-foreground backdrop:bg-black/60"} aria-label="Member details">
    <header className="flex flex-wrap items-center gap-3"><MemberAvatar member={member} /><div className="min-w-0 break-words"><h3 className="break-words text-lg font-bold">{member.user.display_name} <RelationshipBadge username={member.user.username} /></h3><p className="text-sm text-muted">@{member.user.username}</p></div><button className={`${button} ml-auto`} onClick={close}>Close details</button></header>
    <p className="text-sm capitalize">{member.role} · {member.is_suspended ? "Suspended" : "Active"}</p>
    <p className="text-sm text-muted">Joined {new Date(member.joined_at).toLocaleDateString()} | {member.warning_count} {member.warning_count === 1 ? "warning" : "warnings"}</p>
    <Link className="inline-block text-sm font-semibold underline" href={"/user/" + encodeURIComponent(member.user.username)}>View profile</Link>
    {member.is_suspended && <div className="space-y-1 text-sm text-muted">
      {remaining !== null && <p>{remaining} days remaining</p>}
      {member.suspended_until && <p>Ends {new Date(member.suspended_until).toLocaleString()}</p>}
      {member.suspension_reason && <p>{member.suspension_reason}</p>}
    </div>}
    <div className="flex flex-wrap gap-2">{memberActions(member).map(action => <button key={action} disabled={atCapacity(action)} className={button} onClick={() => onAction(action, member)}>{action}</button>)}</div>
    <h4 className="font-bold">Warning history</h4>
    {warnings.error && <Feedback error={warnings.error} retry={warnings.refresh} />}
    {!warnings.error && !warnings.data && <Loading />}
    {warnings.data && warnings.rows.length === 0 && <p className="text-sm text-muted">No warnings recorded.</p>}
    <ul className="space-y-2">{warnings.rows.map(warning => <li key={warning.id} className="rounded-xl border border-theme p-3">
      <p className="whitespace-pre-wrap break-words">{warning.reason}</p>
      <p className="mt-1 text-sm text-muted">{warning.issued_by_name || warning.issued_by} · <time dateTime={warning.created_at}>{new Date(warning.created_at).toLocaleString()}</time></p>
    </li>)}</ul>
    {warnings.next && <button className={button} disabled={warnings.busy} onClick={() => void warnings.more()}>{warnings.busy ? "Loading…" : "Load more warnings"}</button>}
  </dialog>;
}

type RosterCallbacksWithoutSelect = Pick<RosterCallbacks, "onAction">;
