"use client";

import { toast } from "sonner";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileText, PenLine, Users } from "lucide-react";
import { getCommunities, joinCommunity } from "@/lib/api/communities";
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

async function loadHub() {
  const hub = await getCommunityHub();
  if (![hub.random_posts, hub.trending_articles, hub.suggested_communities].every(Array.isArray)) {
    throw new Error("Invalid community hub response.");
  }
  return { hub, loadedAt: Date.now() };
}

export default function CommunitiesHub({ directory }: { directory: React.ReactNode }) {
  const { data, error, refresh } = useRequest(loadHub);
  const [showDirectory, setShowDirectory] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    function onFocus() {
      if (data && Date.now() - data.loadedAt >= 60_000) refresh();
    }
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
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
        <button className={button} aria-expanded={showDirectory || Boolean(error)} onClick={() => setShowDirectory(value => !value)} disabled={Boolean(error)}>Community directory</button>
      </div>
    </header>
    {error && <Feedback error={error} retry={refresh} />}
    {!data && !error && <Loading />}
    {data && <HubSections hub={data.hub} />}
    {(showDirectory || error) && directory}
  </main>;
}

function HubSections({ hub }: { hub: HubResponse }) {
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

  const suggested = hub.suggested_communities.filter(community => !community.is_member && !joined.includes(community.slug)).slice(0, 5);
  const discover = hub.random_posts.filter(post => post.status === "approved" && !hub.suggested_communities.some(community =>
    joined.includes(community.slug) && [community.id, community.slug].includes(post.community))).slice(0, 5);
  const trending = hub.trending_articles.filter(post => post.kind === "article" && post.status === "approved").slice(0, 5);

  return <div className="space-y-8">
    <section aria-labelledby="discover-heading">
      <h2 id="discover-heading" className="mb-3 text-lg font-bold">Discover</h2>
      <div className="flex snap-x gap-3 overflow-x-auto pb-3">
        {discover.map(post => {
          const community = hub.suggested_communities.find(item => [item.id, item.slug].includes(post.community)) ?? badges.get(post.community);
          const KindIcon = post.kind === "article" ? FileText : PenLine;
          return <article className={`${panel} flex w-72 shrink-0 snap-start flex-col gap-3`} key={post.id}>
            <div className="flex items-center gap-2 text-sm">{community && <><CommunityIcon community={community} />{community.name}</>}</div>
            <CommunityAuthor author={post.author_info} anonymous={post.is_anonymous} />
            <ContentLink post={post} slug={community?.slug}><span className="flex items-center gap-2 text-xs font-semibold capitalize text-purple-500"><KindIcon size={14} />{post.kind}</span><p className="mt-1 break-words">{excerpt(post.content, 100) || "Read more"}</p></ContentLink>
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
        {suggested.map(community => {
          const isMember = joining.includes(community.slug);
          return <article key={community.id} className={`${panel} w-64 shrink-0 snap-start space-y-3`}>
            <Link href={`/communities/${community.slug}`} className="flex items-center gap-2 font-semibold hover:text-purple-500"><CommunityIcon community={community} />{community.name}</Link>
            <p className="text-sm text-muted">{community.member_count + Number(isMember)} members</p>
            <button className={primary} disabled={isMember} onClick={() => void join(community)}>{isMember ? "Joining…" : "Join"}</button>
          </article>;
        })}
      </div>
      {!suggested.length && <p className="text-sm text-muted">No suggested communities right now.</p>}
    </section>
    <section aria-labelledby="trending-heading">
      <h2 id="trending-heading" className="mb-3 text-lg font-bold">Trending articles</h2>
      <div className="space-y-3">
        {trending.map(post => {
          const community = hub.suggested_communities.find(item => [item.id, item.slug].includes(post.community)) ?? badges.get(post.community);
          return <article className={`${panel} space-y-3`} key={post.id}>
            {community && <span className="flex items-center gap-2 text-sm"><CommunityIcon community={community} />{community.name}</span>}
            <ContentLink post={post} slug={community?.slug}><h3 className="text-xl font-bold">{post.title}</h3></ContentLink>
            <CommunityAuthor author={post.author_info} anonymous={post.is_anonymous} />
            <p className="text-sm text-muted">{excerpt(post.content, 160)}</p>
            {typeof post.reaction_count === "number" && typeof post.comments_count === "number" ?
              <p className="text-sm text-muted">{post.reaction_count + post.comments_count} reactions and comments</p> : <Engagement post={post} />}
          </article>;
        })}
        {!trending.length && <p className="text-sm text-muted">No trending articles right now.</p>}
      </div>
    </section>
  </div>;
}
