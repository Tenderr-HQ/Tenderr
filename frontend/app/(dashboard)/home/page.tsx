
"use client";

import { reportFailure } from "@/lib/toast";

import { useEffect, useLayoutEffect, useState, useRef } from "react";
import { Inbox } from "lucide-react";
import PostCard, {
  type PostCardData,
} from "@/components/posts/PostCard";
import { mapPostToCardData } from "@/components/posts/post-card-utils";

import {
  getFeed,
  FEED_TABS,
  FEED_TAB_LABELS,
  type FeedTab,
} from "@/lib/api/posts";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<FeedTab>("for_you");
  const [session, setSession] = useState(0);
  const [ended, setEnded] = useState(false);
  const refresh = () => setSession(value => value + 1);

  // Next preserves hidden routes with Activity. Retire the feed on hide
  // so reconnecting its effects cannot resume an old pagination request.
  useLayoutEffect(() => () => setSession(value => value + 1), []);

  useEffect(() => {
    const end = () => setEnded(true);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    const navigate = () => {
      if (activeTab === "for_you" && location.pathname === "/home") refresh();
    };
    window.addEventListener("ornder:session-change", end);
    window.addEventListener("ornder:session-expired", end);
    window.addEventListener("pageshow", restore);
    window.addEventListener("popstate", navigate);
    return () => {
      window.removeEventListener("ornder:session-change", end);
      window.removeEventListener("ornder:session-expired", end);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("popstate", navigate);
    };
  }, [activeTab]);

  if (ended) return null;
  return <Feed key={activeTab + session} activeTab={activeTab} select={setActiveTab} refresh={refresh} />;
}

function Feed({ activeTab, select, refresh }: {
  activeTab: FeedTab;
  select: (tab: FeedTab) => void;
  refresh: () => void;
}) {
  const seed = useRef<string | null>(null);
  const [missingSeed, setMissingSeed] = useState(false);
  const [{ posts, progressed }, setFeed] = useState<{ posts: PostCardData[]; progressed: boolean }>({ posts: [], progressed: false });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState(1);
  const [nextPage, setNextPage] = useState<number | null>(null);
  const hasMore = nextPage === page + 1;
  const [loadingMore, setLoadingMore] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const more = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function fetchPosts() {
      try {
        if (page === 1) setIsLoading(true);
        else setLoadingMore(true);
        setError("");
        if (activeTab === "for_you" && page > 1 && !seed.current) {
          setMissingSeed(true);
          setNextPage(null);
          return;
        }
        const response = await getFeed({ tab: activeTab, page, seed: seed.current ?? undefined }, controller.signal);
        if (controller.signal.aborted) return;
        const cards = response.results.map(mapPostToCardData);
        if (activeTab === "for_you" && page === 1) {
          seed.current = response.feedSeed;
          setMissingSeed(Boolean(response.next && !seed.current));
        }
        setFeed(({ posts: current }) => {
          const rows = new Map((page === 1 ? [] : current).map(post => [post.id, post]));
          for (const post of cards) if (!rows.has(post.id)) rows.set(post.id, post);
          // Stop automatic paging when a stale page contains only duplicates.
          return { posts: [...rows.values()], progressed: page === 1 || rows.size > current.length };
        });
        setNextPage(response.next && cards.length && (activeTab !== "for_you" || seed.current) ? page + 1 : null);
      } catch {
        if (!controller.signal.aborted) reportFailure(setError, "Unable to load posts. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setLoadingMore(false);
        }
      }
    }
    queueMicrotask(() => {
      if (!controller.signal.aborted) void fetchPosts();
    });
    return () => controller.abort();
  }, [activeTab, page, attempt]);

  useEffect(() => {
    const button = more.current;
    if (!button || !progressed || !hasMore || error || loadingMore || isLoading || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && button.isConnected) {
        observer.disconnect();
        setPage(page + 1);
      }
    }, { rootMargin: "200px" });
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMore, progressed, page, error, loadingMore, isLoading]);

  return (
    <div className="mx-auto max-w-3xl space-y-5 text-foreground transition-colors duration-200">

      {/* Feed Tabs */}
      <div className="border-b border-theme">
        <div
          className="flex items-center gap-6 overflow-x-auto"
          role="tablist"
          aria-label="Feed categories"
        >
          {FEED_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => { if (tab !== activeTab) select(tab); else if (tab === "for_you") refresh(); }}
              className={`relative shrink-0 pb-3 text-sm font-medium transition-colors ${
                activeTab === tab
                  ? "text-purple-500"
                  : "text-muted hover:text-foreground"
              }`}
            >
              {FEED_TAB_LABELS[tab]}

              {activeTab === tab && (
                <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-purple-500" />
              )}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "for_you" && (
        <div className="flex items-center justify-end gap-3 text-sm">
          {missingSeed && <span role="status">Refresh to continue loading posts.</span>}
          <button type="button" className="min-h-11 font-semibold text-purple-500" onClick={refresh}>Refresh feed</button>
        </div>
      )}

      {/* Loading State */}
      {isLoading &&
        [1, 2, 3].map((item) => (
          <div
            key={item}
            className="ornder-skeleton rounded-2xl border border-theme bg-surface p-5 sm:p-6"
          >
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-surface-elevated" />

              <div className="space-y-2">
                <div className="h-3.5 w-28 rounded-lg bg-surface-elevated" />
                <div className="h-3 w-20 rounded-lg bg-surface-elevated" />
              </div>
            </div>

            <div className="mt-5 h-4 w-full rounded-lg bg-surface-elevated" />
            <div className="mt-3 h-4 w-11/12 rounded-lg bg-surface-elevated" />
            <div className="mt-3 h-4 w-2/3 rounded-lg bg-surface-elevated" />
          </div>
        ))}

      {!isLoading && error && <button type="button" className="my-4 font-semibold text-purple-500 underline" onClick={() => setAttempt(value => value + 1)}>Try again</button>}

      {/* Empty State */}
      {!isLoading && !error && posts.length === 0 && (
        <div className="rounded-2xl border border-dashed border-theme bg-surface px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/10 text-purple-500 ring-1 ring-inset ring-purple-500/20">
            <Inbox size={22} />
          </div>

          <p className="mt-4 font-semibold text-foreground">
            No posts yet
          </p>

          <p className="mt-2 text-sm text-muted">
            There are no posts available in this feed right now.
          </p>
        </div>
      )}

      {/* Posts */}
      {!isLoading &&
        (!error || page > 1) &&
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
          />
        ))}
      {!isLoading && !error && hasMore && (
        <button type="button" ref={more} disabled={loadingMore} onClick={() => setPage(page + 1)}
          className="min-h-11 w-full text-sm font-semibold text-purple-500 disabled:opacity-50">
          {loadingMore ? "Loading..." : "Load more posts"}
        </button>
      )}
    </div>
  );
}
