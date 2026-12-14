"use client";

import { toast } from "sonner";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, PenLine, Users } from "lucide-react";
import { getCachedMe } from "@/lib/api/accounts";
import { getCommunities, joinCommunity, membershipRevision } from "@/lib/api/communities";
import { communityError, getCommunityHub, getNextCommunityPage } from "@/lib/api/communities-v2";
import type { CommunityV2, HubResponse } from "@/lib/api/communities-v2";
import { button, CommunityAuthor, ContentLink, Engagement, excerpt, Feedback, Loading, panel, primary, safeUrl, useRequest } from "./shared";

export function CommunityIcon({ community, className = "size-8" }: { community: CommunityV2; className?: string }) {
  const url = safeUrl(community.icon_url);
  return <span className={`inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-purple-500/15 text-purple-500 ${className}`}>
    {url ? (
      // eslint-disable-next-line @next/next/no-img-element -- API supplies external icon URLs.
      <img src={url} alt="" className="size-full object-cover" />
    ) : <Users size={18} aria-hidden />}
  </span>;
}

export async function findCommunities(ids: Set<string>) {
  const matches = new Map<string, CommunityV2>();
  if (!ids.size) return matches;
  let page = await getCommunities();
  while (true) {
    for (const community of page.results) {
      for (const key of [community.id, community.slug]) {
        if (ids.has(key)) matches.set(key, community);
      }
    }
    if (matches.size === ids.size || !page.next) return matches;
    page = await getNextCommunityPage<CommunityV2>(page.next, "communities/");
  }
}

const staleTime = 60_000;

async function fetchHub() {
  const hub = await getCommunityHub();
  if (![hub.random_posts, hub.trending_articles, hub.suggested_communities].every(Array.isArray)) {
    throw new Error("Invalid community hub response.");
  }
  return { hub, loadedAt: Date.now() };
}

// Bind cached data to the existing account object, which is cleared on sign-out.
const cache = new WeakMap<object, { revision: number; expires: number; request: ReturnType<typeof fetchHub> }>();

async function loadHub(force = false) {
  const viewer = await getCachedMe().catch(() => null);
  if (!viewer) return fetchHub();
  const previous = cache.get(viewer);
  if (!force && previous?.revision === membershipRevision && Date.now() < previous.expires) return previous.request;
  const entry = { revision: membershipRevision, expires: Date.now() + staleTime, request: fetchHub() };
  cache.set(viewer, entry);
  try {
    return await entry.request;
  } catch (error) {
    if (cache.get(viewer) === entry) cache.delete(viewer);
    throw error;
  }
}

export default function CommunitiesHub({ directory }: { directory: React.ReactNode }) {
  const force = useRef(false);
  const load = useCallback(() => {
    const reload = force.current;
    force.current = false;
    return loadHub(reload);
  }, []);
  const { data, error, refresh: reload } = useRequest(load);
  const refresh = useCallback(() => {
    force.current = true;
    reload();
  }, [reload]);
  const [showDirectory, setShowDirectory] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    function onFocus() {
      if (data && Date.now() - data.loadedAt >= staleTime) refresh();
    }
    window.addEventListener("focus", onFocus);
    window.addEventListener("community-membership", refresh);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("community-membership", refresh);
    };
  }, [data, refresh]);

  return <main className="mx-auto max-w-5xl space-y-6 pb-10 text-foreground"
    onTouchStart={event => { const point = event.touches[0];
      touch.current = window.scrollY <= 0 && event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null; }}
    onTouchEnd={event => {
      const point = event.changedTouches[0];
      if (touch.current && point && point.clientY - touch.current.y > 75 &&
          point.clientY - touch.current.y > Math.abs(point.clientX - touch.current.x)) refresh();
      touch.current = null;
    }}
    onTouchCancel={() => { touch.current = null; }}>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">Communities</h1>
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={refresh}>Refresh</button>
        <button className={button} aria-expanded={showDirectory || Boolean(error)} onClick={() => setShowDirectory(value => !value)} disabled={Boolean(error)}>My communities & directory</button>
      </div>
    </header>
    {error && <Feedback error={error} retry={refresh} />}
    {!data && !error && <Loading />}
    {data && <HubSections key={data.loadedAt} loadedAt={data.loadedAt} hub={data.hub} />}
    {(showDirectory || error) && <div key={data?.loadedAt}>{directory}</div>}
  </main>;
}

function HubSections({ hub, loadedAt }: { hub: HubResponse; loadedAt: number }) {
  const [joined, setJoined] = useState<string[]>([]);
  const [joining, setJoining] = useState<string[]>([]);
  const [joinError, setJoinError] = useState("");
  const locks = useRef(new Set<string>());
  const [badges, setBadges] = useState<Map<string, CommunityV2>>(new Map());

  useEffect(() => {
    let active = true;
    const ids = new Set([...hub.random_posts, ...hub.trending_articles].map(post => post.community));
    for (const community of hub.suggested_communities) {
      ids.delete(community.id);
      ids.delete(community.slug);
    }
    void findCommunities(ids).then(matches => { if (active) setBadges(matches); }).catch(() => { if (active) setBadges(new Map()); });
    return () => { active = false; };
  }, [hub]);

  async function join(community: CommunityV2) {
    const { slug } = community;
    if (locks.current.has(slug)) return;
    locks.current.add(slug);
    setJoining(previous => [...previous, slug]);
    setJoinError("");
    try {
      const response = await joinCommunity(slug);
      if (response.joined !== true) throw new Error("Membership was not confirmed.");
      setJoined(previous => [...previous, slug]);
      toast.success("Community joined.");
    } catch (error) { setJoinError(communityError(error, "Community not found.")); }
    finally {
      locks.current.delete(slug);
      setJoining(previous => previous.filter(item => item !== slug));
    }
  }

  const recent = (created: string, days: number) => Date.parse(created) >= loadedAt - days * 86_400_000;
  const suggested = hub.suggested_communities.filter(community => !community.is_member && !joined.includes(community.slug)).sort((a, b) => b.member_count - a.member_count).slice(0, 5);
  const discover = hub.random_posts.filter(post => post.status === "approved" && !post.is_archived && recent(post.created_at, 7) && !badges.get(post.community)?.is_member && !hub.suggested_communities.some(community =>
    (community.is_member || joined.includes(community.slug)) && [community.id, community.slug].includes(post.community))).slice(0, 5);
  const trending = hub.trending_articles.filter(post => post.kind === "article" && post.status === "approved" && !post.is_archived && recent(post.created_at, 30)).slice(0, 5);

  return <div className="space-y-8">
    <section aria-labelledby="discover-heading">
      <h2 id="discover-heading" className="mb-3 text-lg font-bold">Discover</h2>
      <div className="flex snap-x gap-3 overflow-x-auto pb-3">
        {discover.map(post => {
          const community = hub.suggested_communities.find(item => [item.id, item.slug].includes(post.community)) ?? badges.get(post.community);
          const KindIcon = post.kind === "article" ? FileText : PenLine;
          return <article className={`${panel} relative flex w-72 max-w-full shrink-0 snap-start flex-col gap-3`} key={post.id}>
            <div className="flex items-center gap-2 text-sm">{community && <><CommunityIcon community={community} />{community.name}</>}</div>
            <CommunityAuthor createdAt={post.created_at} author={post.author_info} anonymous={post.is_anonymous} />
            <ContentLink stretch post={post} slug={community?.slug}><span className="flex items-center gap-2 text-xs font-semibold capitalize text-purple-500"><KindIcon size={14} />{post.kind}</span><p className="mt-1 break-words">{(post.kind === "article" ? excerpt(post.content, 100) : post.content.slice(0, 100)) || "Read more"}</p></ContentLink>
            <Engagement post={post} />
          </article>;
        })}
      </div>
      {!discover.length && <p className="text-sm text-muted">No recent content to discover.</p>}
    </section>
    <section aria-labelledby="suggested-heading">
      <h2 id="suggested-heading" className="mb-3 text-lg font-bold">Suggested communities</h2>
      {joinError && <Feedback error={joinError} />}
      <div className="flex snap-x gap-3 overflow-x-auto pb-3">
        {suggested.map(community => <CommunityCard key={community.id}
          community={{ ...community, is_member: joining.includes(community.slug) }}
          join={() => void join(community)} />)}
      </div>
      {!suggested.length && <p className="text-sm text-muted">No suggested communities right now.</p>}
    </section>
    <section aria-labelledby="trending-heading">
      <h2 id="trending-heading" className="mb-3 text-lg font-bold">Trending articles</h2>
      <div className="space-y-3">
        {trending.map(post => {
          const community = hub.suggested_communities.find(item => [item.id, item.slug].includes(post.community)) ?? badges.get(post.community);
          return <article className={`${panel} relative space-y-3`} key={post.id}>
            {community && <span className="flex items-center gap-2 text-sm"><CommunityIcon community={community} />{community.name}</span>}
            <ContentLink stretch post={post} slug={community?.slug}><h3 className="text-xl font-bold">{post.title}</h3></ContentLink>
            <CommunityAuthor createdAt={post.created_at} author={post.author_info} anonymous={post.is_anonymous} />
            <p className="text-sm text-muted">{excerpt(post.content, 160)}</p>
            <Engagement post={post} />
          </article>;
        })}
        {!trending.length && <p className="text-sm text-muted">No trending articles right now.</p>}
      </div>
    </section>
  </div>;
}

function CommunityCard({ community, join }: { community: CommunityV2; join: () => void }) {
  return <article className={panel + " flex w-64 max-w-full shrink-0 snap-start flex-col gap-3"}>
    <Link href={"/communities/" + community.slug} className="flex items-center gap-2 break-words font-semibold hover:text-purple-500">
      <CommunityIcon community={community} />{community.name}
    </Link>
    <p className="mt-auto text-sm text-muted">{community.member_count + Number(community.is_member)} members</p>
    <button className={primary} disabled={community.is_member} onClick={join}>{community.is_member ? "Joined" : "Join"}</button>
  </article>;
}
