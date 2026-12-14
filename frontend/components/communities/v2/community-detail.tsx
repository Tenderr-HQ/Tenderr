"use client";

import { toast } from "sonner";

import { useCallback, useRef, useState } from "react";
import Link from "next/link";
import { BriefcaseBusiness, Camera, Globe, MessageCircle, Pin, ShieldCheck } from "lucide-react";
import PostCardTools from "@/components/posts/PostCardTools";
import { getCachedMe } from "@/lib/api/accounts";
import { deleteCommunityPost, joinCommunity, leaveCommunity } from "@/lib/api/communities";
import { approveCommunityPost, canPublish, canReview, visiblePost, communityError, getCommunityPostsV2, getCommunityV2, isCommunityModerator, pinCommunityPost, rejectCommunityPost } from "@/lib/api/communities-v2";
import type { CommunityDetailV2, CommunityKind, CommunityPostV2 } from "@/lib/api/communities-v2";
import { CommunityIcon, findCommunities } from "./hub";
import { button, ConfirmAction, CommunityAuthor, CommunityMedia, contentHref, ContentLink, Engagement, excerpt, Feedback, Loading, panel, primary, safeUrl, usePaged, useRequest } from "./shared";

export function useCommunity(slug: string) {
  const load = useCallback(() => getCommunityV2(slug), [slug]);
  return useRequest(load, "Community not found.");
}

export default function CommunityDetail({ slug }: { slug: string }) {
  const community = useCommunity(slug);
  if (community.error) return <Feedback error={community.error} retry={community.refresh} />;
  if (!community.data) return <Loading />;
  return <CommunityContent community={community.data} refresh={community.refresh} />;
}

function CommunityContent({ community, refresh }: { community: CommunityDetailV2; refresh: () => void }) {
  const [kind, setKind] = useState<CommunityKind>("post");
  const base = `/communities/${community.slug}`;
  return <main className="mx-auto max-w-4xl space-y-5 pb-12 text-foreground">
    <Link href="/communities" className="text-sm text-muted hover:text-purple-500">← Communities</Link>
    <CommunityHeader key={community.slug} community={community} refresh={refresh} />
    {community.viewer_is_suspended && <p role="status" className={panel}>Your membership is suspended. You can still read approved content.</p>}
    <nav className="flex flex-wrap gap-2" aria-label="Community sections">
      {(["post", "article"] as const).map(tab => <button key={tab} className={kind === tab ? primary : button} aria-pressed={kind === tab} onClick={() => setKind(tab)}>{tab === "post" ? "Posts" : "Articles"}</button>)}
      <Link className={button} href={`${base}/discussions`}>Discussions</Link>
      {canPublish(community) &&
        <Link className={`${primary} sm:ml-auto`} href={`${base}/create?kind=${kind}`}>Create {kind}</Link>}
    </nav>
    <CommunityFeed key={`${community.slug}:${kind}:${community.viewer_role}`} community={community} kind={kind} refreshCommunity={refresh} />
  </main>;
}

function CommunityHeader({ community, refresh }: { community: CommunityDetailV2; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState("");
  const [membership, setMembership] = useState<{ source: CommunityDetailV2; joined: boolean }>();
  const joined = membership?.source === community ? membership.joined : community.is_member;
  const loadStats = useCallback(async () => {
    const slug = community.slug;
    const [directory, posts, articles] = await Promise.allSettled([
      typeof community.member_count === "number" ? undefined : findCommunities(new Set([slug])),
      getCommunityPostsV2(slug, "post"),
      getCommunityPostsV2(slug, "article"),
    ]);
    return {
      members: directory.status === "fulfilled" ? directory.value?.get(slug)?.member_count : undefined,
      posts: posts.status === "fulfilled" ? posts.value?.count : undefined,
      articles: articles.status === "fulfilled" ? articles.value?.count : undefined,
    };
  }, [community]);
  const stats = useRequest(loadStats).data;
  const members = community.member_count ?? stats?.members;
  const memberCount = typeof members === "number" ? Math.max(0, members + Number(joined) - Number(community.is_member)) : undefined;
  const postCount = stats?.posts;
  const articleCount = stats?.articles;
  const banner = safeUrl(community.banner_url);
  const socials = [
    { label: "X", url: community.twitter_url },
    { label: "Instagram", url: community.instagram_url, icon: Camera },
    { label: "LinkedIn", url: community.linkedin_url, icon: BriefcaseBusiness },
    { label: "Discord", url: community.discord_url, icon: MessageCircle },
    { label: "Website", url: community.website_url, icon: Globe },
  ];
  async function updateMembership() {
    const target = !joined;
    if (target) {
      const response = await joinCommunity(community.slug);
      if (response.joined !== true) throw new Error("Membership was not confirmed.");
    } else {
      const response = await leaveCommunity(community.slug);
      if (typeof response.left !== "boolean") throw new Error("Membership was not confirmed.");
    }
    toast.success(target ? "Community joined." : "You left the community.");
    setMembership({ source: community, joined: target });
    refresh();
  }
  return <header className="overflow-hidden rounded-2xl border border-theme bg-surface">
    <div className="h-32 bg-purple-700 sm:h-44">
      {banner && (
        // eslint-disable-next-line @next/next/no-img-element -- API supplies the banner URL.
        <img src={banner} alt="" className="size-full object-cover" />
      )}
    </div>
    <div className="space-y-4 px-4 pb-5 sm:px-6">
      <div className="relative -mt-10 flex flex-wrap items-end justify-between gap-2">
        <CommunityIcon community={community} className="size-20 border-4 border-theme bg-surface" />
        <div className="flex flex-wrap gap-2">
          {community.viewer_role === "admin" && !community.viewer_is_suspended && <Link className={button} href={`/communities/${community.slug}/manage`}>Manage</Link>}
          <button className={joined ? button : primary} disabled={busy} onClick={async () => {
            if (joined) { setConfirmLeave(true); return; }
            setBusy(true);
            setError("");
            try { await updateMembership(); } catch (error) { setError(communityError(error, "Community not found.")); } finally { setBusy(false); }
          }}>{busy ? "Joining…" : joined ? "Leave" : "Join"}</button>
        </div>
      </div>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{community.name}</h1>
          {isCommunityModerator(community.viewer_role) && <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/10 px-2.5 py-1 text-xs font-semibold capitalize text-purple-500"><ShieldCheck size={14} />{community.viewer_role}</span>}
        </div>
        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted">{community.description}</p>
      </div>
      <div className="flex flex-wrap gap-4 text-sm text-muted">
        {typeof memberCount === "number" && <span>{memberCount.toLocaleString()} members</span>}
        {typeof postCount === "number" && <span>{postCount.toLocaleString()} posts</span>}
        {typeof articleCount === "number" && <span>{articleCount.toLocaleString()} articles</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {socials.map(({ label, url, icon: Icon }) => {
          const href = safeUrl(url);
          return href && <a key={label} className={button} aria-label={label} href={href} target="_blank" rel="noopener noreferrer">{Icon ? <Icon size={18} /> : <span aria-hidden>𝕏</span>}</a>;
        })}
      </div>
      {community.admins?.length > 0 && <details className="text-sm">
        <summary className="cursor-pointer font-semibold">Community administrators</summary>
        <ul className="mt-2 space-y-2">{community.admins.map(admin => <li key={admin.id}>
          <Link className="hover:underline" href={"/user/" + encodeURIComponent(admin.username)}>{admin.display_name} @{admin.username}</Link>
        </li>)}</ul>
      </details>}
      {error && <Feedback error={error} />}
      {confirmLeave && <ConfirmAction title="Leave community" description="Leaving a community doesn’t hide its posts. You can rejoin anytime." run={updateMembership} close={() => setConfirmLeave(false)} />}
    </div>
  </header>;
}

function CommunityFeed({ community, kind, refreshCommunity }: { community: CommunityDetailV2; kind: CommunityKind; refreshCommunity: () => void }) {
  const slug = community.slug;
  const load = useCallback(() => getCommunityPostsV2(slug, kind), [slug, kind]);
  const viewer = useRequest(getCachedMe).data;
  const feed = usePaged(load, `communities/${slug}/posts/`);
  const [filterPending, setFilterPending] = useState(false);
  const [updates, setUpdates] = useState<Record<string, CommunityPostV2 | null>>({});
  const canModerate = canReview(community);
  const rows = feed.rows.flatMap(item => {
    const post = item.id in updates ? updates[item.id] : item;
    if (!post || post.kind !== kind || post.is_archived) return [];
    if (!visiblePost(community, post)) return [];
    if (canModerate && filterPending && post.status !== "pending") return [];
    return [post];
  }).sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned));

  return <section aria-label={kind === "post" ? "Posts" : "Articles"} className="space-y-4">
    {canModerate && <label className="flex items-center gap-2 text-sm"><input className="accent-purple-600" type="checkbox" checked={filterPending} onChange={event => setFilterPending(event.target.checked)} /> Pending review</label>}
    {feed.error && <Feedback error={feed.error} retry={feed.refresh} />}
    {!feed.error && !feed.data && <Loading />}
    {feed.data && !rows.length && <p className={`${panel} text-muted`}>{filterPending ? "No items pending review on this page." : `No ${kind}s to show yet.`}</p>}
    {rows.map(post => <CommunityPostCard viewer={viewer?.username} key={post.id} post={post} community={community} update={updated => {
      setUpdates(previous => ({ ...previous, [post.id]: updated }));
      if (!updated) refreshCommunity();
    }} />)}
    {feed.pageError && <Feedback error={feed.pageError} />}
    {feed.next && <button className={button} disabled={feed.busy} onClick={() => void feed.more()}>{feed.busy ? "Loading…" : "Load more"}</button>}
  </section>;
}

type PostAction = "Reject" | "Pin" | "Unpin";

function CommunityPostCard({ post, community, update, viewer }: { viewer?: string; post: CommunityPostV2; community: CommunityDetailV2; update: (post: CommunityPostV2 | null) => void }) {
  const [action, setAction] = useState<PostAction>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const approveLock = useRef(false);
  const canModerate = canReview(community, post);
  const canPin = canModerate && community.viewer_role === "admin";
  const preview = post.kind === "article" ? excerpt(post.content, 200) : post.content.length > 200 ? `${post.content.slice(0, 200)}…` : post.content;
  async function approve() {
    if (approveLock.current) return;
    approveLock.current = true;
    setBusy(true);
    setError("");
    try {
      const updated = await approveCommunityPost(post.id);
      if (updated.id !== post.id || updated.status !== "approved") throw new Error("Approval was not confirmed.");
      update(updated);
      toast.success("Post approved.");
    } catch (error) { setError(communityError(error)); }
    finally { approveLock.current = false; setBusy(false); }
  }
  return <article id={"post-" + post.id} className={`${panel} space-y-4`}>
    {post.kind === "article" && <h2 className="break-words text-xl font-bold"><ContentLink post={post} slug={community.slug}>{post.title}</ContentLink></h2>}
    <header className="flex flex-wrap items-center gap-3">
      <CommunityAuthor createdAt={post.created_at} author={post.author_info} anonymous={post.is_anonymous} />
      {post.is_pinned && <span className="flex items-center gap-1 text-xs text-muted"><Pin size={14} /> Pinned</span>}
      {canModerate && post.status && <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${post.status === "pending" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : post.status === "rejected" ? "bg-red-500/10 text-red-500" : "bg-green-500/10 text-green-600 dark:text-green-400"}`}>{post.status}</span>}
      <div className="ml-auto">
        <PostCardTools
          postId={post.id}
          postHref={contentHref(post, community.slug)}
          community={community.name}
          createdAt={post.created_at}
          isAnonymous={post.is_anonymous}
          authorUsername={viewer && !post.is_anonymous && post.author_info.type === "public" &&
            post.author_info.clickable && viewer !== post.author_info.username ? post.author_info.username ?? undefined : undefined}
          communityActions={{
            pinned: post.is_pinned,
            pin: canPin ? () => setAction(post.is_pinned ? "Unpin" : "Pin") : undefined,
          }}
          canArchive={post.can_delete === true && !community.viewer_is_suspended}
          archiveLabel="Delete"
          onArchive={async () => {
            await deleteCommunityPost(community.slug, post.id);
            update(null);
          }}
        />
      </div>
    </header>
    {post.kind === "article" && <CommunityMedia post={post} />}
    <p className="whitespace-pre-wrap break-words leading-7">{preview}</p>
    {post.kind === "post" && <CommunityMedia post={post} />}
    <footer className="flex flex-wrap items-center justify-between gap-3">
      <Engagement post={post} actions />
      <ContentLink post={post} slug={community.slug}>{preview.endsWith("…") ? "Read more" : "Open " + post.kind}</ContentLink>
    </footer>
    {canModerate && post.status === "pending" && <div className="flex gap-2"><button className={primary} disabled={busy} onClick={() => void approve()}>{busy ? "Approving…" : "Approve"}</button><button className={button} disabled={busy} onClick={() => setAction("Reject")}>Reject</button></div>}
    {error && <Feedback error={error} />}
    {action && <ConfirmAction title={action} reason={action === "Reject"} close={() => setAction(undefined)} run={async reason => {
      const updated = action === "Reject" ? await rejectCommunityPost(post.id, reason) : await pinCommunityPost(community.slug, post.id);
      if (updated.id !== post.id || (action === "Reject" && updated.status !== "rejected") ||
          (action !== "Reject" && updated.is_pinned !== (action === "Pin"))) throw new Error("Content update was not confirmed.");
      update(updated);
      toast.success(action === "Reject" ? "Post rejected." : updated.is_pinned ? "Post pinned." : "Post unpinned.");
    }} />}
  </article>;
}
