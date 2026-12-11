
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getCachedMe, getMyCompanions } from "@/lib/api/accounts";
import { getCommunities, getMyCommunities } from "@/lib/api/communities";
import { apiClient } from "@/lib/api/client";
import { getMyPosts } from "@/lib/api/posts";
import type { CommunityDto, MeDto, MembershipDto, Paginated, PostDto } from "@/lib/api/types";
import { Users } from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";
import ReactionEmoji from "@/components/posts/ReactionEmoji";
import PostCardTools from "@/components/posts/PostCardTools";
import { deletePost } from "@/lib/api/posts";

const categoryLabels: Record<string, string> = {
  career: "Career",
  family: "Family",
  education: "Education",
  lifestyle: "Lifestyle",
  relationship: "Relationship",
  mental_wellbeing: "Mental Wellbeing",
  personal_growth: "Personal Growth",
};

function formatDate(date: string) {
  if (!date) return "Recently joined";

  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

function formatPostDate(date: string) {
  return new Date(date).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatPostTime(date: string) {
  return new Date(date).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

/* Post content with five-line expansion */
function ProfilePostContent({ content }: { content: string }) {
  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);

  const contentRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const element = contentRef.current;

    if (!element) return;

    const checkHeight = () => {
      if (!expanded) {
        setIsClamped(
          element.scrollHeight > element.clientHeight + 1
        );
      }
    };

    const frame = requestAnimationFrame(checkHeight);

    const observer = new ResizeObserver(checkHeight);
    observer.observe(element);

    window.addEventListener("resize", checkHeight);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", checkHeight);
    };
  }, [content, expanded]);

  return (
    <>
      <p
        ref={contentRef}
        className="mt-5 whitespace-pre-wrap break-words text-sm leading-7 text-foreground"
        style={{
          display: expanded ? "block" : "-webkit-box",
          WebkitLineClamp: expanded ? "unset" : 5,
          WebkitBoxOrient: "vertical",
          overflow: expanded ? "visible" : "hidden",
        }}
      >
        {content}
      </p>

      {(isClamped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((previous) => !previous)}
          aria-expanded={expanded}
          className="mt-2 text-xs font-semibold text-purple-500 transition-colors hover:text-purple-400"
        >
          {expanded ? "See less" : "See more"}
        </button>
      )}
    </>
  );
}

export default function ProfilePage() {
  const [activeTab, setActiveTab] = useState("Posts");

  const [user, setUser] = useState<MeDto | null>(null);
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [communities, setCommunities] = useState<CommunityDto[]>([]);
  const [communitiesLoading, setCommunitiesLoading] = useState(true);
  const [communitiesError, setCommunitiesError] = useState("");
  const [companionsCount, setCompanionsCount] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(true);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);

  const [error, setError] = useState("");
  const [postsError, setPostsError] = useState("");
  const [loadMoreError, setLoadMoreError] = useState("");

  const [page, setPage] = useState(2);
  const [hasMorePosts, setHasMorePosts] = useState(false);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const loadingMoreRef = useRef(false);

  // Fetch current user's profile
  useEffect(() => {
    let cancelled = false;

    async function fetchProfile() {
      try {
        setError("");

        const data = await getCachedMe();

        if (!cancelled) {
          setUser(data);
        }
      } catch {
        if (!cancelled) {
          setError("We couldn't load your profile. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchCommunities() {
      try {
        setCommunitiesError("");
        try {
          let page = await getMyCommunities();
          const memberships = [...page.results];
          while (page.next) {
            const { data } = await apiClient.get<Paginated<MembershipDto>>(page.next);
            memberships.push(...data.results);
            page = data;
          }
          if (!cancelled) setCommunities(memberships.map((membership) => membership.community));
        } catch {
          // The community list also exposes the viewer's is_member flag.
          // Use it as a read-only fallback if the dedicated memberships route is unavailable.
          let page = await getCommunities();
          const joined = [...page.results.filter((community) => community.is_member)];
          while (page.next) {
            const { data } = await apiClient.get<Paginated<CommunityDto>>(page.next);
            joined.push(...data.results.filter((community) => community.is_member));
            page = data;
          }
          if (!cancelled) setCommunities(joined);
        }
      } catch (err) {
        if (!cancelled) {
          setCommunitiesError(err instanceof Error ? err.message : "We couldn't load your communities.");
        }
      } finally {
        if (!cancelled) setCommunitiesLoading(false);
      }
    }

    void fetchCommunities();
    return () => { cancelled = true; };
  }, []);

  // Fetch the first page of the current user's posts
  useEffect(() => {
    let cancelled = false;

    async function fetchMyPosts() {
      try {
        setPostsError("");

        const response = await getMyPosts(1);

        if (cancelled) return;

        setPosts(response.results);
        setHasMorePosts(Boolean(response.next));
        setPage(2);
      } catch {
        if (!cancelled) {
          setPostsError("Couldn't load your posts. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setPostsLoading(false);
        }
      }
    }

    fetchMyPosts();

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch accepted companions
  useEffect(() => {
    let cancelled = false;

    async function fetchCompanions() {
      try {
        const response = await getMyCompanions();

        if (!cancelled) {
          setCompanionsCount(response.count);
        }
      } catch {
        if (!cancelled) {
          setCompanionsCount(null);
        }
      }
    }

    fetchCompanions();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load the next page of posts
  const fetchNextPosts = useCallback(async () => {
    if (
      loadingMoreRef.current ||
      loadingMorePosts ||
      postsLoading ||
      !hasMorePosts
    ) {
      return;
    }

    loadingMoreRef.current = true;
    setLoadingMorePosts(true);
    setLoadMoreError("");

    try {
      const response = await getMyPosts(page);

      setPosts((currentPosts) => {
        // Avoid adding posts that are already in the list
        const existingIds = new Set(currentPosts.map((post) => post.id));

        const newPosts = response.results.filter(
          (post) => !existingIds.has(post.id)
        );

        return [...currentPosts, ...newPosts];
      });

      setHasMorePosts(Boolean(response.next));
      setPage((currentPage) => currentPage + 1);
    } catch {
      setLoadMoreError("Couldn't load more posts. Please try again.");
    } finally {
      loadingMoreRef.current = false;
      setLoadingMorePosts(false);
    }
  }, [page, hasMorePosts, loadingMorePosts, postsLoading]);

  // Automatically load more posts when the bottom loader becomes visible
  useEffect(() => {
    const target = loadMoreRef.current;

    if (
      !target ||
      !hasMorePosts ||
      postsLoading ||
      loadingMorePosts ||
      loadMoreError
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextPosts();
        }
      },
      {
        rootMargin: "300px",
      }
    );

    observer.observe(target);

    return () => {
      observer.disconnect();
    };
  }, [
    fetchNextPosts,
    hasMorePosts,
    postsLoading,
    loadingMorePosts,
    loadMoreError,
  ]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl ornder-skeleton">
        <div className="h-40 rounded-2xl bg-surface-elevated" />
        <div className="mt-5 h-8 w-48 rounded bg-surface-elevated" />
        <div className="mt-3 h-4 w-32 rounded bg-surface-elevated" />
        <div className="mt-8 h-32 rounded-2xl bg-surface-elevated" />
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="mx-auto max-w-4xl rounded-2xl border border-theme bg-surface p-8 text-center">
        <p className="text-sm text-red-500">
          {error || "Profile information is unavailable."}
        </p>

        <button
          onClick={() => window.location.reload()}
          className="mt-4 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700"
        >
          Try again
        </button>
      </div>
    );
  }

  const displayName =
    user.display_name || user.full_name || user.username;

  const initials = displayName
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const bio =
    user.bio ||
    "You haven't added a bio yet. Tell people a little about yourself.";

  return (
    <div className="mx-auto max-w-4xl text-foreground transition-colors duration-200">
      {/* Profile header */}
      <section className="overflow-hidden rounded-2xl border border-theme bg-surface">
        {/* Cover banner */}
        <div className="h-32 bg-gradient-to-r from-purple-950 via-purple-800 to-[#251437] sm:h-40" />

        <div className="px-5 pb-6 sm:px-7">
          {/* Avatar and edit button */}
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-4">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-[var(--surface)] bg-purple-600 text-3xl font-bold text-white">
              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={`${displayName}'s profile`}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials
              )}
            </div>

            <Link
              href="/settings/edit-profile"
              className="rounded-xl border border-theme px-4 py-2.5 text-sm font-semibold text-foreground transition hover:border-purple-500 hover:bg-purple-500/10"
            >
              Edit profile
            </Link>
          </div>

          {/* User information */}
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-foreground">
                {displayName}
              </h1>

              {user.is_verified_admin && (
                <VerifiedAdminBadge />
              )}
            </div>

            <p className="mt-1 text-sm text-purple-500">
              @{user.username}
            </p>

            <p className="mt-4 max-w-xl text-sm leading-7 text-foreground">
              {bio}
            </p>

            <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
              <span>◷ Joined {formatDate(user.date_joined)}</span>
            </div>
          </div>

          {/* Companions statistic */}
          <div className="mt-7 border-t border-theme pt-6">
            <Link
              href="/profile/companions"
              className="group inline-block rounded-lg transition"
            >
              <p className="text-xl font-bold text-foreground transition group-hover:text-purple-500">
                {companionsCount === null ? "—" : companionsCount}
              </p>

              <p className="mt-1 text-xs text-muted transition group-hover:text-purple-500">
                Companions
              </p>
            </Link>
          </div>
        </div>
      </section>

      {/* Profile navigation */}
      <div className="mt-7 flex gap-7 border-b border-theme">
        {["Posts", "Communities", "About"].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`relative pb-3 text-sm font-medium transition ${
              activeTab === tab
                ? "text-purple-500"
                : "text-muted hover:text-foreground"
            }`}
          >
            {tab}

            {activeTab === tab && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-purple-500" />
            )}
          </button>
        ))}
      </div>

      {/* Posts tab */}
      {activeTab === "Posts" && (
        <div className="mt-5 space-y-4">
          {postsLoading ? (
            [1, 2].map((item) => (
              <div
                key={item}
                className="ornder-skeleton rounded-2xl border border-theme bg-surface p-6"
              >
                <div className="h-10 w-40 rounded bg-surface-elevated" />
                <div className="mt-5 h-4 w-full rounded bg-surface-elevated" />
                <div className="mt-3 h-4 w-3/4 rounded bg-surface-elevated" />
              </div>
            ))
          ) : postsError ? (
            <div className="rounded-2xl border border-theme bg-surface p-6 text-center">
              <p className="text-sm text-red-500">{postsError}</p>

              <button
                onClick={() => window.location.reload()}
                className="mt-4 rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700"
              >
                Try again
              </button>
            </div>
          ) : posts.length === 0 ? (
            <div className="rounded-2xl border border-theme bg-surface px-5 py-12 text-center">
              <h3 className="text-lg font-semibold text-foreground">
                No posts yet
              </h3>

              <p className="mt-2 text-sm text-muted">
                Your thoughts deserve to be heard. Create your first post!
              </p>

              <Link
                href="/create-post"
                className="mt-5 inline-flex rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700"
              >
                Create a post
              </Link>
            </div>
          ) : (
            <>
              {posts.map((post) => {
                const author = post.author_info;
                const isAnonymous =
                  post.is_anonymous || author.type === "anonymous";

                const authorName = isAnonymous
                  ? "Anonymous"
                  : author.display || displayName;

                const authorInitials = authorName
                  .trim()
                  .split(/\s+/)
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();

                return (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-theme bg-surface p-5 sm:p-6"
                  >
                    {/* Author information */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-500/10 text-sm font-bold text-purple-500">
                          {isAnonymous ? (
                            <img
                              src="/anonymous-avatar.png"
                              alt="Anonymous"
                              className="h-full w-full object-cover"
                            />
                          ) : author.avatar_url ? (
                            <img
                              src={author.avatar_url}
                              alt={authorName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            authorInitials
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-foreground">
                              {authorName}
                            </span>

                            {!isAnonymous && author.is_verified_admin && (
                              <VerifiedAdminBadge size={16} />
                            )}
                          </div>

                          <p className="mt-0.5 text-xs text-muted">
                            {formatPostDate(post.created_at)} ·{" "}
                            {formatPostTime(post.created_at)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <span className="hidden rounded-full bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-500 sm:inline-flex">
                          {categoryLabels[post.category] || post.category}
                        </span>
                        <PostCardTools
                          postId={post.id}
                          authorUsername={post.author_info.type === "public" && !post.is_mine ? post.author_info.username ?? undefined : undefined}
                          isOwnPost
                          isAnonymous={isAnonymous}
                          category={categoryLabels[post.category] || post.category}
                          createdAt={post.created_at}
                          commentsEnabled={post.allow_comments}
                          canArchive={post.is_mine}
                          onArchive={post.is_mine ? async () => {
                            await deletePost(post.id);
                            setPosts((current) => current.filter((item) => item.id !== post.id));
                          } : undefined}
                        />
                      </div>
                    </div>

                    {/* Post content */}
                    <ProfilePostContent content={post.content} />

                    {/* Post reactions */}
                    <div className="mt-5 flex flex-wrap items-center gap-5 border-t border-theme pt-4 text-xs text-muted">
                      <span className="inline-flex items-center gap-1.5"><ReactionEmoji type="love" className="size-4" /> {post.reactions.love} likes</span>

                      <span className="inline-flex items-center gap-1.5"><ReactionEmoji type="me_too" className="size-4" /> {post.reactions.me_too} me too</span>

                      <span>▤ {post.comments_count ?? 0} comments</span>
                    </div>
                  </article>
                );
              })}

              {/* Infinite scroll trigger */}
              {hasMorePosts && (
                <div
                  ref={loadMoreRef}
                  className="flex min-h-16 items-center justify-center py-4"
                >
                  {loadingMorePosts && (
                    <p className="text-sm text-muted">
                      Loading more posts...
                    </p>
                  )}
                </div>
              )}

              {/* Load-more error and retry */}
              {loadMoreError && (
                <div className="py-4 text-center">
                  <p className="text-sm text-red-500">
                    {loadMoreError}
                  </p>

                  <button
                    onClick={() => void fetchNextPosts()}
                    disabled={loadingMorePosts}
                    className="mt-3 rounded-xl border border-theme px-4 py-2 text-sm font-semibold text-purple-500 transition hover:bg-purple-500/10 disabled:opacity-50"
                  >
                    Try again
                  </button>
                </div>
              )}

              {/* End of posts */}
              {!hasMorePosts && (
                <p className="py-5 text-center text-xs text-muted">
                  You&apos;re all caught up.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {/* Communities tab */}
      {activeTab === "Communities" && (
        <section className="mt-5">
          {communitiesLoading ? (
            <div className="flex min-h-48 items-center justify-center rounded-2xl border border-theme bg-surface">
              <OrnderSpinner size={30} label="Loading communities" className="text-purple-500" />
            </div>
          ) : communitiesError ? (
            <div className="rounded-2xl border border-theme bg-surface p-6 text-center">
              <p role="alert" className="text-sm text-red-500">{communitiesError}</p>
              <button type="button" onClick={() => window.location.reload()} className="mt-4 text-sm font-semibold text-purple-500">Try again</button>
            </div>
          ) : communities.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-theme bg-surface px-5 py-12 text-center">
              <Users size={28} className="mx-auto text-purple-500" />
              <h2 className="mt-4 font-semibold">You haven&apos;t joined any communities yet</h2>
              <p className="mt-2 text-sm text-muted">Find a supportive space and connect with people who understand.</p>
              <Link href="/communities" className="mt-5 inline-flex rounded-xl bg-purple-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-700">Explore communities</Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {communities.map((community) => (
                <Link key={community.id} href={`/communities/${community.slug}`} className="group overflow-hidden rounded-2xl border border-theme bg-surface transition hover:border-purple-500/40">
                  <div className="relative flex h-28 items-end overflow-hidden bg-gradient-to-br from-purple-950 via-purple-700 to-[#24103d] p-4">
                    {community.banner_url && <img src={community.banner_url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
                    <h3 className="relative text-lg font-semibold text-white">{community.name}</h3>
                  </div>
                  <div className="p-4">
                    <p className="line-clamp-2 text-sm leading-6 text-muted">{community.description}</p>
                    <p className="mt-3 text-xs text-muted">{community.member_count.toLocaleString()} members · Community member</p>
                    <span className="mt-4 inline-flex text-sm font-semibold text-purple-500 transition group-hover:text-purple-400">Visit community →</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}

      {/* About tab */}
      {activeTab === "About" && (
        <section className="mt-5 rounded-2xl border border-theme bg-surface p-5 sm:p-6">
          <h2 className="text-base font-semibold text-foreground">
            About this profile
          </h2>

          <div className="mt-5 space-y-5">
            <div>
              <p className="text-xs text-muted">Display name</p>
              <p className="mt-1 text-sm text-foreground">
                {displayName}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted">Username</p>
              <p className="mt-1 text-sm text-foreground">
                @{user.username}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted">Email</p>
              <p className="mt-1 text-sm text-foreground">
                {user.email}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted">Bio</p>
              <p className="mt-1 text-sm leading-6 text-foreground">
                {bio}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted">Member since</p>
              <p className="mt-1 text-sm text-foreground">
                {formatDate(user.date_joined)}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted">Profile visibility</p>
              <p className="mt-1 text-sm text-foreground">
                {user.is_profile_private ? "Private" : "Public"}
              </p>
            </div>
          </div>

          <Link
            href="/settings/edit-profile"
            className="mt-7 inline-flex rounded-xl border border-theme px-4 py-2.5 text-sm font-semibold text-purple-500 transition hover:bg-purple-500/10"
          >
            Edit your information
          </Link>
        </section>
      )}
    </div>
  );
}
