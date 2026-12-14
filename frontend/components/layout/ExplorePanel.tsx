
"use client";

import RelativeTimestamp from "@/components/ui/RelativeTimestamp";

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
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";
import PostCardTools from "@/components/posts/PostCardTools";
import { deletePost } from "@/lib/api/posts";

import {
  searchEverything,
  type SearchResults,
} from "@/lib/api/explore";

type SearchTab = "users" | "posts" | "communities";

const HISTORY_KEY = "Ornder_explore_search_history";
const MAX_HISTORY = 15;

export default function ExplorePanel() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [activeTab, setActiveTab] = useState<SearchTab>("users");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [searchHistory, setSearchHistory] = useState<string[]>([]);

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
      localStorage.removeItem(HISTORY_KEY);
    }
  }, []);

  // Save history whenever it changes.
  useEffect(() => {
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(searchHistory)
    );
  }, [searchHistory]);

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

  // Search backend with debounce.
  useEffect(() => {
    const trimmedQuery = query.trim();

    if (trimmedQuery.length < 2) {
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
          saveSearch(trimmedQuery);
        }
      } catch {
        if (isActive) {
          setResults(null);
          setError("Something went wrong. Please try again.");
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
  }, [query]);

  const tabs: {
    id: SearchTab;
    label: string;
    count: number;
    icon: typeof Users;
  }[] = [
    {
      id: "users",
      label: "Users",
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
    <div className="flex min-h-full flex-col bg-background px-5 py-7 text-foreground transition-colors duration-200">
      <div className="mb-7">
        <h2 className="text-lg font-semibold text-foreground">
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
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search Ornder..."
          className="w-full rounded-xl border border-theme bg-surface-elevated py-3 pl-11 pr-10 text-sm text-foreground outline-none transition placeholder:text-muted focus:border-purple-500/60"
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
          ) : (
            <div className="rounded-xl border border-dashed border-theme bg-surface px-4 py-8 text-center">
              <Compass size={26} className="mx-auto text-muted" />
              <p className="mt-3 text-sm font-medium text-foreground">
                Explore Ornder
              </p>
              <p className="mt-1 text-xs leading-5 text-muted">
                Find people, discover conversations and join communities.
              </p>
            </div>
          )}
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
        <p className="mt-6 rounded-lg bg-red-500/10 px-3 py-3 text-center text-xs text-red-500">
          {error}
        </p>
      )}

      {/* Search results */}
      {results && !isLoading && !error && (
        <div className="mt-6">
          <div className="mb-5 grid grid-cols-3 gap-1 rounded-xl bg-surface-elevated p-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-xs transition ${
                    activeTab === tab.id
                      ? "bg-purple-500/15 text-purple-500"
                      : "text-muted hover:text-foreground"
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
              {activeTab === "users" &&
                results.users.results.map((user) => (
                  <Link
                    key={user.id}
                    href={`/user/${encodeURIComponent(user.username)}`}
                    className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-surface-elevated"
                  >
                    {user.avatar_url ? (
                      <img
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
                      </div>
                      <p className="truncate text-xs text-muted">
                        @{user.username}
                      </p>
                    </div>
                  </Link>
                ))}

              {/* Posts */}
              {activeTab === "posts" &&
                results.posts.results.map((post) => (
                  <article
                    key={post.id}
                    className="rounded-xl border border-theme bg-surface p-3 transition hover:border-purple-500/30 hover:bg-surface-elevated"
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className="text-xs font-medium capitalize text-purple-500">
                        {post.category.replace("_", " ")}
                      </span>
                      <PostCardTools
                        postId={post.id}
                        authorUsername={post.author_info.type === "public" && !post.is_mine ? post.author_info.username ?? undefined : undefined}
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
                    </div>
                    <Link href={`/post/${post.id}`} className="block rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-purple-500">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-[10px] text-muted">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-500/10 text-[10px] font-semibold text-purple-500">
                            {post.author_info.type === "anonymous" ? (
                              <img src="/anonymous-avatar.png" alt="Anonymous avatar" className="h-full w-full object-cover" />
                            ) : post.author_info.avatar_url ? (
                              <img src={post.author_info.avatar_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              post.author_info.display.charAt(0).toUpperCase()
                            )}
                        </span>
                        <span className="min-w-0">
                          <span className="inline-flex max-w-full items-center gap-1">
                            <span className="truncate">
                              {post.author_info.type === "anonymous" ? "Anonymous" : post.author_info.display}
                            </span>
                            {post.author_info.type !== "anonymous" && post.author_info.is_verified_admin && <VerifiedAdminBadge size={14} />}
                          </span>
                        </span>
                        <RelativeTimestamp value={post.created_at} separator className="text-[10px] text-muted" />
                      </span>

                    <p className="line-clamp-3 text-sm leading-5 text-foreground">
                      {post.content}
                    </p>

                    <div className="mt-3 flex items-center gap-3 text-xs text-muted">
                      <span>{post.reactions.love} reactions</span>
                      <span>{post.comments_count ?? 0} comments</span>
                    </div>
                    </Link>
                  </article>
                ))}

              {/* Communities */}
              {activeTab === "communities" &&
                results.communities.results.map((community) => (
                  <Link
                    key={community.id}
                    href={`/communities/${community.slug}`}
                    className="block rounded-xl border border-theme bg-surface p-3 transition hover:bg-surface-elevated"
                  >
                    <div className="flex items-center gap-3">
                      {community.banner_url ? (
                        <img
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
