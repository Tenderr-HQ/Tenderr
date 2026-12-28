"use client";

import NextImage from "next/image";
import { RelationshipBadge } from "@/components/identity/UnityBadge";
import { reportFailure } from "@/lib/toast";


import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Search,
  Users,
  MessageCircle,
  Compass,
  Clock,
  X,
  Trash2,
  Heart,
  TrendingUp,
  ArrowUpRight,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";
import PostHeader from "@/components/posts/PostHeader";
import { deletePost } from "@/lib/api/posts";

import {
  searchEverything,
  type SearchResults,
} from "@/lib/api/explore";

import { getCommunityHub } from "@/lib/api/communities-v2";
import type { HubResponse } from "@/lib/api/communities-v2";

type SearchTab = "all" | "users" | "posts" | "communities";
type DiscoveryTab = "for-you" | "trending" | "communities";

const HISTORY_KEY = "Ornder_explore_search_history";
const MAX_HISTORY = 15;

import { useRemovedPosts } from "@/lib/api/removed-posts";

export default function ExplorePanel() {
  const removed = useRemovedPosts();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [activeTab, setActiveTab] = useState<SearchTab>("all");
  const [isLoading, setIsLoading] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [error, setError] = useState("");
  const [searchHistory, setSearchHistory] = useState<string[]>([]);

  const [discoveryTab, setDiscoveryTab] = useState<DiscoveryTab>("for-you");
  const [hub, setHub] = useState<HubResponse | null>(null);
  const [hubError, setHubError] = useState(false);
  const [hubAttempt, setHubAttempt] = useState(0);
  const [historyReady, setHistoryReady] = useState(false);
  const [resolvedQuery, setResolvedQuery] = useState("");

  useEffect(() => {
    let active = true;
    getCommunityHub().then(data => {
      if (active) setHub(data);
    }).catch(() => {
      if (active) setHubError(true);
    });
    return () => { active = false; };
  }, [hubAttempt]);

  // Load search history from localStorage.
  useEffect(() => {
    try {
      const savedHistory = localStorage.getItem(HISTORY_KEY);

      if (savedHistory) {
        const parsed: unknown = JSON.parse(savedHistory);

        if (Array.isArray(parsed)) {
          // Restore persisted search history after reading browser storage.
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setSearchHistory(
            parsed.filter(
              (item): item is string =>
                typeof item === "string"
            ).slice(0, MAX_HISTORY)
          );
        }
      }
    } catch {
      // Storage may be unavailable.
    }
    setHistoryReady(true);
  }, []);

  // Save history whenever it changes.
  useEffect(() => {
    if (!historyReady) return;
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(searchHistory)); } catch { /* Storage unavailable. */ }
  }, [searchHistory, historyReady]);

  // Add a successful search to history.
  const saveSearch = (value: string) => {
    const cleanedQuery = value.trim();

    if (!cleanedQuery) return;

    setSearchHistory((previous) => {
      const updated = [
        cleanedQuery,
        ...previous.filter(
          (item) =>
            item.toLowerCase() !== cleanedQuery.toLowerCase()
        ),
      ].slice(0, MAX_HISTORY);

      return updated;
    });
  };

  // Remove one search from history.
  const removeSearch = (value: string) => {
    setSearchHistory((previous) =>
      previous.filter((item) => item !== value)
    );
  };

  // Clear all search history.
  const clearHistory = () => {
    setSearchHistory([]);
  };

  // Keep the query, never reuse a result set across privacy changes.
  useEffect(() => {
    function resetPeople() {
      setResults(null);
      setSearchAttempt(value => value + 1);
    }
    window.addEventListener("ornder:profile-privacy", resetPeople);
    document.addEventListener("visibilitychange", resetPeople);
    return () => {
      window.removeEventListener("ornder:profile-privacy", resetPeople);
      document.removeEventListener("visibilitychange", resetPeople);
    };
  }, []);

  // Search backend with debounce.
  useEffect(() => {
    const trimmedQuery = query.trim();

    if (document.hidden || trimmedQuery.length < 2) {
      // Clear stale search results when the query is no longer searchable.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults(null);
      setError("");
      setIsLoading(false);
      return;
    }

    let isActive = true;

    const timer = setTimeout(async () => {
      try {
        setIsLoading(true);
        setError("");

        const data = await searchEverything(trimmedQuery);

        if (isActive) {
          setResults(data);
          setResolvedQuery(trimmedQuery);
          saveSearch(trimmedQuery);
        }
      } catch {
        if (isActive) {
          setResults(null);
          setResolvedQuery(trimmedQuery);
          reportFailure(setError, "Something went wrong. Please try again.");
        }
      } finally {
        if (isActive) {
          setIsLoading(false);
        }
      }
    }, 300);

    return () => {
      isActive = false;
      clearTimeout(timer);
    };
  }, [query, searchAttempt]);

  const tabs: {
    id: SearchTab;
    label: string;
    count: number;
    icon: typeof Users;
  }[] = [
    { id: "all", label: "All", count: (results?.users.count ?? 0) + (results?.posts.count ?? 0) + (results?.communities.count ?? 0), icon: Search },
    {
      id: "users",
      label: "People",
      count: results?.users.count ?? 0,
      icon: Users,
    },
    {
      id: "posts",
      label: "Posts",
      count: results?.posts.count ?? 0,
      icon: MessageCircle,
    },
    {
      id: "communities",
      label: "Communities",
      count: results?.communities.count ?? 0,
      icon: Compass,
    },
  ];

  const hasResults =
    (results?.users.count ?? 0) > 0 ||
    (results?.posts.count ?? 0) > 0 ||
    (results?.communities.count ?? 0) > 0;

  return (
    <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col bg-background px-3 py-4 sm:px-6 text-foreground transition-colors duration-200">
      <div className="mb-4">
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          Explore
        </h2>
        <p className="mt-1 text-sm text-muted">
          Discover people, posts and communities.
        </p>
      </div>

      {/* Search input */}
      <div className="relative">
        <Search
          size={17}
          className="absolute left-4 top-1/2 -translate-y-1/2 text-muted"
        />

        <input
          type="text"
          value={query}
          onChange={(event) => { setQuery(event.target.value); setActiveTab("all"); }}
          aria-label="Search Ornder"
          placeholder="Search Ornder"
          className="w-full rounded-full border border-theme bg-surface-elevated py-3 pl-11 pr-10 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-purple-500/60"
        />

        {isLoading ? (
          <OrnderSpinner
            size={20}
            label="Searching"
            className="absolute right-4 top-1/2 -translate-y-1/2 text-purple-500"
          />
        ) : query.length > 0 ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Clear search"
            className="absolute right-4 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
          >
            <X size={17} />
          </button>
        ) : null}
      </div>

      {/* Initial state and search history */}
      {query.trim().length === 0 && (
        <div className="mt-7">
          {searchHistory.length > 0 ? (
            <>
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock size={16} className="text-muted" />
                  <h3 className="text-sm font-semibold text-foreground">
                    Recent searches
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={clearHistory}
                  className="flex items-center gap-1 text-xs text-muted transition hover:text-red-500"
                >
                  <Trash2 size={13} />
                  Clear all
                </button>
              </div>

              <div className="space-y-1">
                {searchHistory.map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-3 rounded-xl px-2 py-3 transition hover:bg-surface-elevated"
                  >
                    <Clock
                      size={16}
                      className="shrink-0 text-muted"
                    />

                    <button
                      type="button"
                      onClick={() => setQuery(item)}
                      className="min-w-0 flex-1 truncate text-left text-sm text-foreground"
                    >
                      {item}
                    </button>

                    <button
                      type="button"
                      onClick={() => removeSearch(item)}
                      aria-label={`Remove ${item} from search history`}
                      className="shrink-0 rounded-full p-1 text-muted transition hover:bg-red-500/10 hover:text-red-500"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </>
          ) : null}
        </div>
      )}

      {!query.trim() && (
        <div className="mt-5">
          <nav aria-label="Explore sections" className="flex overflow-x-auto border-b border-theme">
            {([{id: "for-you", label: "Discover"}, {id: "trending", label: "Trending"}, {id: "communities", label: "Communities"}] as const).map(tab => (
              <button key={tab.id} type="button" aria-pressed={discoveryTab === tab.id} onClick={() => setDiscoveryTab(tab.id)} className={`min-h-12 flex-1 whitespace-nowrap border-b-2 px-3 text-sm font-semibold ${discoveryTab === tab.id ? "border-purple-500 text-purple-500" : "border-transparent text-muted"}`}>{tab.label}</button>
            ))}
          </nav>
          {hubError ? <div className="py-8 text-center text-sm text-muted">Discovery is temporarily unavailable. <button type="button" className="text-purple-500 underline" onClick={() => { setHubError(false); setHubAttempt(n => n + 1); }}>Try again</button></div> : !hub ? <div className="flex justify-center py-10"><OrnderSpinner size={28} label="Loading discovery" /></div> : <>
            {discoveryTab === "for-you" && <section className="py-4"><h3 className="mb-3 text-lg font-bold">Discover conversations</h3>
              {hub.random_posts.filter(post => post.status === "approved" && !post.is_archived).slice(0, 5).map(post => <div key={post.id} className="border-b border-theme py-4"><p className="text-xs font-semibold text-purple-500 capitalize">{post.kind}</p><p className="mt-2 line-clamp-3 break-words text-sm">{post.title || post.content}</p><Link href="/communities" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-purple-500">Explore communities <ArrowUpRight size={14} /></Link></div>)}
              {!hub.random_posts.some(post => post.status === "approved" && !post.is_archived) && <p className="text-sm text-muted">No recent conversations.</p>}
            </section>}
            {discoveryTab !== "communities" && <section className="py-4"><h3 className="mb-3 flex items-center gap-2 text-lg font-bold"><TrendingUp size={20} className="text-purple-500" />Trending articles</h3>
              {hub.trending_articles.filter(post => post.status === "approved" && !post.is_archived).slice(0, 5).map(post => <div key={post.id} className="border-b border-theme py-4"><p className="text-xs text-muted">Community article</p><p className="mt-1 break-words font-semibold">{post.title}</p><Link href="/communities" className="mt-2 inline-block text-xs font-semibold text-purple-500">Explore communities</Link></div>)}
              {!hub.trending_articles.some(post => post.status === "approved" && !post.is_archived) && <p className="text-sm text-muted">No trending articles right now.</p>}
            </section>}
            {discoveryTab !== "trending" && <section className="py-4"><h3 className="mb-3 text-lg font-bold">Suggested communities</h3>
              {hub.suggested_communities.filter(c => !c.is_member).slice(0, 5).map(c => <Link key={c.id} href={`/communities/${encodeURIComponent(c.slug)}`} className="flex items-center gap-3 border-b border-theme py-4"><span className="grid size-11 shrink-0 place-items-center rounded-full bg-purple-500/10 text-purple-500"><Users size={20} /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{c.name}</span><span className="text-xs text-muted">{c.member_count} members</span></span><span className="rounded-full border border-theme px-3 py-2 text-xs font-semibold">View</span></Link>)}
              {!hub.suggested_communities.some(c => !c.is_member) && <p className="text-sm text-muted">No suggested communities right now.</p>}
            </section>}
          </>}
        </div>
      )}

      {/* Minimum characters */}
      {query.trim().length === 1 && (
        <p className="mt-6 text-center text-xs text-muted">
          Enter at least 2 characters to search.
        </p>
      )}

      {/* Loading */}
      {query.trim().length >= 2 && isLoading && (
        <div className="flex justify-center py-10">
          <OrnderSpinner size={28} label="Searching" className="text-purple-500" />
        </div>
      )}

      {/* Error */}
      {query.trim().length >= 2 && !isLoading && error && (
        <button type="button" className="my-4 font-semibold text-purple-500 underline" onClick={() => setSearchAttempt(value => value + 1)}>Try again</button>
      )}

      {/* Search results */}
      {results && resolvedQuery === query.trim() && query.trim().length >= 2 && !isLoading && !error && (
        <div className="mt-6">
          <div className="mb-4 flex overflow-x-auto border-b border-theme">
            {tabs.map((tab) => {
              const Icon = tab.icon;

              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex min-h-12 flex-1 items-center justify-center gap-1 whitespace-nowrap border-b-2 px-2 text-xs font-semibold transition ${
                    activeTab === tab.id
                      ? "border-purple-500 text-purple-500"
                      : "border-transparent text-muted hover:text-foreground"
                  }`}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  <span className="text-[10px] opacity-70">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {!hasResults ? (
            <div className="py-8 text-center">
              <Search size={24} className="mx-auto text-muted" />
              <p className="mt-3 text-sm text-muted">
                No results for &quot;{query}&quot;.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Users */}
              {(activeTab === "all" || activeTab === "users") && <div className="flex items-center justify-between pt-3"><h3 className="font-bold">People</h3>{activeTab === "all" && <button type="button" className="text-xs font-semibold text-purple-500" onClick={() => setActiveTab("users")}>See all</button>}</div>}
              {(activeTab === "all" || activeTab === "users") && !results.users.results.length && <p className="py-3 text-sm text-muted">No people found.</p>}
              {(activeTab === "all" || activeTab === "users") &&
                results.users.results.slice(0, activeTab === "all" ? 3 : undefined).map((user) => (
                  <Link
                    key={user.id}
                    href={`/user/${encodeURIComponent(user.username)}`}
                    className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-surface-elevated"
                  >
                    {user.avatar_url ? (
                      <NextImage width={176} height={176} loading="eager" unoptimized
                        src={user.avatar_url}
                        alt={user.display_name}
                        className="h-10 w-10 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-purple-500/15 text-sm font-semibold text-purple-500">
                        {(user.display_name || user.username)
                          .charAt(0)
                          .toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {user.display_name || user.username}
                        </p>
                        {user.is_verified_admin && (
                          <VerifiedAdminBadge size={14} />
                        )}
                        <RelationshipBadge person={user} />
                      </div>
                      <p className="truncate text-xs text-muted">
                        @{user.username}
                      </p>
                    </div>
                  </Link>
                ))}

              {/* Posts */}
              {(activeTab === "all" || activeTab === "posts") && <div className="flex items-center justify-between pt-3"><h3 className="font-bold">Posts</h3>{activeTab === "all" && <button type="button" className="text-xs font-semibold text-purple-500" onClick={() => setActiveTab("posts")}>See all</button>}</div>}
              {(activeTab === "all" || activeTab === "posts") && !results.posts.results.some(post => !removed.has(post.id)) && <p className="py-3 text-sm text-muted">No posts found.</p>}
              {(activeTab === "all" || activeTab === "posts") &&
                results.posts.results.filter(post => !removed.has(post.id)).slice(0, activeTab === "all" ? 3 : undefined).map((post) => (
                  <article
                    key={post.id}
                    className="border-b border-theme py-4 transition hover:bg-surface-elevated"
                  >
                    <span className="text-xs font-medium capitalize text-purple-500">
                      {post.category.replace("_", " ")}
                    </span>
                    <PostHeader
                      author={post.author_info}
                      postId={post.id}
                      isOwnPost={post.is_mine}
                      isAnonymous={post.is_anonymous || post.author_info.type === "anonymous"}
                      category={post.category.replace("_", " ")}
                      createdAt={post.created_at}
                      commentsEnabled={post.allow_comments}
                      canArchive={post.is_mine}
                      onArchive={post.is_mine ? async () => {
                        await deletePost(post.id);
                        setResults((current) => current ? {
                          ...current,
                          posts: {
                            ...current.posts,
                            results: current.posts.results.filter((item) => item.id !== post.id),
                            count: Math.max(0, current.posts.count - 1),
                          },
                        } : current);
                      } : undefined}
                    />
                    <Link href={`/post/${post.id}`} className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-purple-500">
                    <p className="line-clamp-3 text-sm leading-5 text-foreground">
                      {post.content}
                    </p>

                    <div className="mt-3 flex items-center gap-3 text-xs text-muted">
                      <span className="inline-flex items-center gap-1"><Heart size={15} />{post.reactions.love} Love</span>
                      <span>{post.comments_count ?? 0} comments</span>
                    </div>
                    </Link>
                  </article>
                ))}

              {/* Communities */}
              {(activeTab === "all" || activeTab === "communities") && <div className="flex items-center justify-between pt-3"><h3 className="font-bold">Communities</h3>{activeTab === "all" && <button type="button" className="text-xs font-semibold text-purple-500" onClick={() => setActiveTab("communities")}>See all</button>}</div>}
              {(activeTab === "all" || activeTab === "communities") && !results.communities.results.length && <p className="py-3 text-sm text-muted">No communities found.</p>}
              {(activeTab === "all" || activeTab === "communities") &&
                results.communities.results.slice(0, activeTab === "all" ? 3 : undefined).map((community) => (
                  <Link
                    key={community.id}
                    href={`/communities/${community.slug}`}
                    className="block rounded-xl border border-theme bg-surface p-3 transition hover:bg-surface-elevated"
                  >
                    <div className="flex items-center gap-3">
                      {community.banner_url ? (
                        <NextImage width={960} height={320} loading="eager" unoptimized
                          src={community.banner_url}
                          alt={community.name}
                          className="h-11 w-11 shrink-0 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-purple-500/15">
                          <Users
                            size={19}
                            className="text-purple-500"
                          />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">
                          {community.name}
                        </p>
                        <p className="text-xs text-muted">
                          {community.member_count} members
                        </p>
                      </div>
                    </div>

                    <p className="mt-3 line-clamp-2 text-xs leading-5 text-muted">
                      {community.description}
                    </p>
                  </Link>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
