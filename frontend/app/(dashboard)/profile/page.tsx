
"use client";

import NextImage from "next/image";
import { reportFailure } from "@/lib/toast";


import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getCachedMe, getMyCompanions } from "@/lib/api/accounts";
import { getCommunities, getMyCommunities } from "@/lib/api/communities";
import { getNextCommunityPage } from "@/lib/api/communities-v2";
import { getMyPosts } from "@/lib/api/posts";
import type { CommunityDto, MeDto, MembershipDto, PostDto } from "@/lib/api/types";
import { CalendarDays, Pencil, Users } from "lucide-react";
import ProfileHeader, { ProfileNavigation } from "@/components/profile/ProfileHeader";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import PostCard from "@/components/posts/PostCard";
import { mapPostToCardData } from "@/components/posts/post-card-utils";

const profileSections = ["Posts", "Communities", "About"] as const;

function formatDate(date: string) {
  if (!date) return "Recently joined";

  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export default function ProfilePage() {
  const [activeTab, setActiveTab] = useState<(typeof profileSections)[number]>("Posts");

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
          reportFailure(setError, "We couldn't load your profile. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchProfile();
    window.addEventListener("ornder:profile-privacy", fetchProfile);

    return () => {
      window.removeEventListener("ornder:profile-privacy", fetchProfile);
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
            const data = await getNextCommunityPage<MembershipDto>(page.next, "communities/me/");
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
            const data = await getCommunities(page.next);
            joined.push(...data.results.filter((community) => community.is_member));
            page = data;
          }
          if (!cancelled) setCommunities(joined);
        }
      } catch (err) {
        if (!cancelled) {
          reportFailure(setCommunitiesError, err instanceof Error ? err.message : "We couldn't load your communities.");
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
          reportFailure(setPostsError, "Couldn't load your posts. Please try again.");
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
      reportFailure(setLoadMoreError, "Couldn't load more posts. Please try again.");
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

  const bio =
    user.bio ||
    "You haven't added a bio yet. Tell people a little about yourself.";

  return (
    <div className="mx-auto max-w-4xl text-foreground transition-colors duration-200">
      <ProfileHeader
        name={displayName}
        username={user.username}
        avatarUrl={user.avatar_url}
        bio={user.bio}
        verified={user.is_verified_admin}
        actions={
          <Link
            href="/settings/edit-profile"
            className="inline-flex min-h-10 items-center gap-2 rounded-full border border-theme px-3.5 text-sm font-semibold text-foreground transition hover:border-purple-500/60 hover:bg-purple-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500"
          >
            <Pencil size={15} aria-hidden="true" />
            Edit profile
          </Link>
        }
        details={
          <>
            <Link href="/profile/companions" className="inline-flex items-center gap-1.5 rounded transition hover:text-foreground focus-visible:outline-2 focus-visible:outline-purple-500">
              <Users size={16} aria-hidden="true" />
              {companionsCount !== null && <strong className="font-semibold text-foreground">{companionsCount.toLocaleString()}</strong>}
              Companions
            </Link>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays size={15} aria-hidden="true" />
              Joined {formatDate(user.date_joined)}
            </span>
          </>
        }
        navigation={<ProfileNavigation items={profileSections} active={activeTab} onChange={setActiveTab} />}
      />

      {/* Posts tab */}
      {activeTab === "Posts" && (
        <div className="mt-5 space-y-5">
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
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={mapPostToCardData(post)}
                  onArchived={() => setPosts((current) => current.filter((item) => item.id !== post.id))}
                />
              ))}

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
                    {community.banner_url && <NextImage width={960} height={320} unoptimized src={community.banner_url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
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
