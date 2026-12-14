
"use client";

import { toast } from "sonner";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Users,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Pin,
  Image as ImageIcon,
  Video,
} from "lucide-react";
import OrnderSpinner from "@/components/ui/OrnderSpinner";

import {
  getCommunity,
  getCommunityPosts,
  joinCommunity,
  leaveCommunity,
  deleteCommunityPost,
} from "@/lib/api/communities";
import { getCachedMe } from "@/lib/api/accounts";

import { apiClient } from "@/lib/api/client";

import CommunityDetail from "@/components/communities/v2/community-detail";
import { communitiesV2Enabled, isCommunityModerator, type CommunityPostV2 } from "@/lib/api/communities-v2";
import CommunityPostComposer from "@/components/communities/community-post-composer";
import AuthorChip from "@/components/identity/author-chip";
import PostCardTools from "@/components/posts/PostCardTools";

import type {
  CommunityDetailDto,
  CommunityPostDto,
  MeDto,
  Paginated,
} from "@/lib/api/types";

function formatDate(date: string) {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "Recently";
  }

  return parsedDate.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function CommunityDetailPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[50vh] items-center justify-center"><OrnderSpinner size={36} label="Loading community" className="text-purple-500" /></div>}>
      {communitiesV2Enabled ? <CommunityRoute /> : <CommunityDetailContent />}
    </Suspense>
  );
}

function CommunityRoute() {
  const { slug } = useParams<{ slug: string }>();
  return <CommunityDetail key={slug} slug={slug} legacy={<CommunityDetailContent />} />;
}

function CommunityDetailContent() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const [community, setCommunity] =
    useState<CommunityDetailDto | null>(null);
  const [currentUser, setCurrentUser] = useState<MeDto | null>(null);

  const [posts, setPosts] = useState<CommunityPostDto[]>([]);
  const [ownedPostIds, setOwnedPostIds] = useState<string[]>([]);
  const [nextPage, setNextPage] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isMembershipLoading, setIsMembershipLoading] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [postActionError, setPostActionError] = useState("");

  const [error, setError] = useState("");
  const [postsError, setPostsError] = useState("");

  // Fetch community details
  const fetchCommunity = useCallback(async () => {
    try {
      setIsLoading(true);
      setError("");

      const [response, me] = await Promise.all([getCommunity(slug), getCachedMe()]);

      setCommunity(response);
      setCurrentUser(me);
    } catch (err) {
      console.error("Community fetch error:", err);
      setError(err instanceof Error ? err.message : "Unable to load this community. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }, [slug]);

  // Fetch community posts
  const fetchPosts = useCallback(async () => {
    try {
      setPostsError("");

      const response = await getCommunityPosts(slug);

      setPosts(response.results ?? []);
      setNextPage(response.next ?? null);
    } catch (err) {
      console.error("Community posts error:", err);
      setPostsError(err instanceof Error ? err.message : "Unable to load community posts.");
    }
  }, [slug]);

  useEffect(() => {
    if (!slug) return;

    void Promise.resolve().then(() => {
      void fetchCommunity();
      void fetchPosts();
    });
  }, [slug, fetchCommunity, fetchPosts]);

  const isCommunityAdmin = useMemo(
    () => Boolean(currentUser && (currentUser.is_staff || community?.admins.some((admin) => admin.id === currentUser.id))),
    [community, currentUser],
  );

  const visiblePosts = posts.filter(item => {
    const post = item as CommunityPostDto & Partial<CommunityPostV2>;
    if (post.kind === "article") return false;
    return !post.status || post.status === "approved" || isCommunityModerator(community?.viewer_role ?? null);
  });

  // Add newly created post to the feed
  const handlePostCreated = (newPost: CommunityPostDto) => {
    setOwnedPostIds((previous) => previous.includes(newPost.id) ? previous : [...previous, newPost.id]);
    void fetchPosts();

    setCommunity((previous) =>
      previous
        ? {
            ...previous,
            post_count: Number(previous.post_count ?? 0) + 1,
          }
        : previous
    );
  };

  const handleDeletePost = async (post: CommunityPostDto) => {
    const confirmed = window.confirm(
      "This will archive the post. It can be restored by a moderator.",
    );
    if (!confirmed || deletingPostId) return;

    try {
      setDeletingPostId(post.id);
      setPostActionError("");
      await deleteCommunityPost(slug, post.id);
      toast.success("Post archived.");
      setPosts((previous) => previous.filter((item) => item.id !== post.id));
      setCommunity((previous) => previous ? {
        ...previous,
        post_count: Math.max(0, previous.post_count - 1),
      } : previous);
    } catch (err) {
      console.error("Community post archive error:", err);
      setPostActionError(err instanceof Error ? err.message : "Unable to archive this post.");
      throw err;
    } finally {
      setDeletingPostId(null);
    }
  };

  const canDeletePost = (post: CommunityPostDto & Partial<CommunityPostV2>) =>
    post.can_delete ?? (isCommunityAdmin ||
      ownedPostIds.includes(post.id) ||
      (post.author_info.type === "public" &&
        post.author_info.username === currentUser?.username));

  // Load more posts
  const loadMorePosts = async () => {
    if (!nextPage || isLoadingMore) return;

    try {
      setIsLoadingMore(true);
      setPostsError("");

      const { data } = await apiClient.get<Paginated<CommunityPostDto>>(
        nextPage
      );

      setPosts((previous) => {
        const existingIds = new Set(previous.map((post) => post.id));

        const newPosts = (data.results ?? []).filter(
          (post) => !existingIds.has(post.id)
        );

        return [...previous, ...newPosts];
      });

      setNextPage(data.next ?? null);
    } catch (err) {
      console.error("Load more posts error:", err);
      setPostsError(err instanceof Error ? err.message : "Unable to load more posts. Please try again.");
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Join or leave community
  const handleMembership = async () => {
    if (!community || isMembershipLoading) return;

    if (community.is_member) {
      const confirmed = window.confirm(
        "Leaving a community doesn't hide its posts. You can rejoin anytime."
      );

      if (!confirmed) return;
    }

    try {
      setIsMembershipLoading(true);
      setError("");

      if (community.is_member) {
        await leaveCommunity(slug);
        toast.success("You left the community.");

        setCommunity((previous) =>
          previous
            ? {
                ...previous,
                is_member: false,
                member_count: Math.max(
                  0,
                  Number(previous.member_count ?? 0) - 1
                ),
              }
            : previous
        );
      } else {
        await joinCommunity(slug);
        toast.success("Community joined.");

        setCommunity((previous) =>
          previous
            ? {
                ...previous,
                is_member: true,
                member_count: Number(previous.member_count ?? 0) + 1,
              }
            : previous
        );
      }
    } catch (err) {
      console.error("Membership update error:", err);
      setError(err instanceof Error ? err.message : "Unable to update your membership. Please try again.");
    } finally {
      setIsMembershipLoading(false);
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <OrnderSpinner size={36} label="Loading community" className="text-purple-500" />
      </div>
    );
  }

  // Error state
  if (error && !community) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-center">
        <p className="text-sm text-red-500">{error}</p>

        <button
          onClick={fetchCommunity}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-purple-700"
        >
          <RefreshCw size={16} />
          Try again
        </button>
      </div>
    );
  }

  if (!community) return null;

  const memberCount = Number(community.member_count ?? 0);
  const postCount = Number(community.post_count ?? 0);

  return (
    <main className="mx-auto w-full max-w-5xl pb-12 text-foreground">
      {/* Back navigation */}
      <Link
        href="/communities"
        className="mb-5 inline-flex items-center gap-2 text-sm text-muted transition hover:text-purple-500"
      >
        <ArrowLeft size={17} />
        Back to communities
      </Link>

      {/* Community header */}
      <section className="overflow-hidden rounded-2xl border border-theme bg-surface">
        <div className="relative h-44 overflow-hidden bg-gradient-to-br from-purple-950 via-purple-700 to-[#24103d] sm:h-60">
          {community.banner_url && (
            <img
              src={community.banner_url}
              alt={`${community.name} banner`}
              className="h-full w-full object-cover"
            />
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

          <div className="absolute bottom-5 left-5 right-5">
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              {community.name}
            </h1>

            {community.is_official && (
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur">
                <ShieldCheck size={14} />
                Official community
              </span>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-sm leading-7 text-muted">
            {community.description}
          </p>

          {/* Statistics */}
          <div className="mt-5 flex flex-wrap items-center gap-5 text-sm text-muted">
            <span className="inline-flex items-center gap-2">
              <Users size={17} className="text-purple-500" />
              {memberCount.toLocaleString()} members
            </span>

            <span className="inline-flex items-center gap-2">
              <MessageCircle size={17} className="text-purple-500" />
              {postCount.toLocaleString()} posts
            </span>
          </div>

          {/* Join / Leave */}
          <button
            onClick={handleMembership}
            disabled={isMembershipLoading}
            className={`mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto ${
              community.is_member
                ? "border border-theme bg-surface text-foreground hover:border-red-500/40 hover:text-red-500"
                : "bg-purple-600 text-white hover:bg-purple-700"
            }`}
          >
            {isMembershipLoading && (
              <OrnderSpinner size={18} label="Updating membership" className="text-current" />
            )}

            {community.is_member ? "Leave community" : "Join community"}
          </button>

          {error && (
            <p className="mt-3 text-sm text-red-500">{error}</p>
          )}
        </div>
      </section>

      {/* Community administrators */}
      {community.admins?.length > 0 && (
        <section className="mt-6 rounded-2xl border border-theme bg-surface p-5">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck size={18} className="text-purple-500" />
            <h2 className="font-semibold">
              Community administrators
            </h2>
          </div>

          <div className="flex flex-wrap gap-4">
            {community.admins.map((admin) => (
              <div
                key={admin.id}
                className="flex items-center gap-3"
              >
                {admin.avatar_url ? (
                  <img
                    src={admin.avatar_url}
                    alt={admin.display_name}
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-500/10 font-semibold text-purple-500">
                    {admin.display_name.charAt(0).toUpperCase()}
                  </div>
                )}

                <div>
                  <p className="flex items-center gap-1 text-sm font-medium">
                    {admin.display_name}
                    <ShieldCheck
                      size={14}
                      className="text-purple-500"
                    />
                  </p>

                  <p className="text-xs text-muted">
                    @{admin.username}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Navigation */}
      <nav className="mt-7 flex gap-6 border-b border-theme">
        <div className="border-b-2 border-purple-500 px-1 pb-3 text-sm font-semibold text-purple-500">
          Posts
        </div>

        <Link
          href={`/communities/${slug}/discussions`}
          className="px-1 pb-3 text-sm font-medium text-muted transition hover:text-purple-500"
        >
          Discussions
        </Link>
      </nav>

      {/* Posts section */}
      <section className="py-7">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Community posts</h2>
            <p className="mt-1 text-sm text-muted">
              Updates, experiences and conversations from this community.
            </p>
          </div>
          <Link href={`/communities/${slug}/posts/create`} className="inline-flex items-center justify-center rounded-xl border border-theme px-4 py-2.5 text-sm font-semibold text-purple-500 transition hover:border-purple-500/40 hover:bg-purple-500/5">
            Open full composer
          </Link>
        </div>

        {/* Post composer
            Any logged-in user can publish a community post for the MVP.
            Membership is required for discussion participation, not reading posts. */}
        <CommunityPostComposer
          slug={slug}
          viewerRole={community.viewer_role}
          onPostCreated={handlePostCreated}
        />

        {postActionError && <p role="alert" className="mb-4 text-sm text-red-500">{postActionError}</p>}

        {/* Posts error */}
        {postsError && visiblePosts.length === 0 && (
          <div className="rounded-xl border border-theme bg-surface p-5 text-center">
            <p className="text-sm text-red-500">{postsError}</p>

            <button
              onClick={fetchPosts}
              className="mt-3 text-sm font-medium text-purple-500"
            >
              Try again
            </button>
          </div>
        )}

        {/* Empty state */}
        {!postsError && visiblePosts.length === 0 && (
          <div className="rounded-2xl border border-dashed border-theme bg-surface px-5 py-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-purple-500/10">
              <MessageCircle size={22} className="text-purple-500" />
            </div>

            <h3 className="mt-4 font-semibold">
              No posts yet
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
              There are no posts in this community yet. Be the first to
              start a conversation.
            </p>
          </div>
        )}

        {/* Posts feed */}
        <div className="space-y-4">
          {visiblePosts.map((post) => (
            <article
              key={post.id}
              id={`post-${post.id}`}
              className="overflow-visible rounded-2xl border border-theme bg-surface p-4 shadow-sm transition-all duration-200 hover:border-purple-500/35 hover:shadow-lg hover:shadow-purple-500/5 sm:p-6"
            >
              {/* Author */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <AuthorChip
                    author={post.author_info}
                  />

                  <p className="mt-1 text-xs text-muted">
                    {formatDate(post.created_at)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {post.is_pinned && (
                    <span className="hidden items-center gap-1 rounded-full bg-purple-500/10 px-3 py-1 text-xs font-medium text-purple-500 sm:inline-flex">
                      <Pin size={13} />
                      Pinned
                    </span>
                  )}
                  <PostCardTools
                    postId={post.id}
                    postHref={`/communities/${slug}#post-${post.id}`}
                    authorUsername={
                      post.author_info.type === "public" &&
                      post.author_info.username !== currentUser?.username
                        ? post.author_info.username ?? undefined
                        : undefined
                    }
                    isOwnPost={
                      post.author_info.type === "public" &&
                      post.author_info.username === currentUser?.username
                    }
                    isAnonymous={post.is_anonymous || post.author_info.type === "anonymous"}
                    category={post.is_admin_post ? "Admin post" : undefined}
                    community={community?.name}
                    createdAt={post.created_at}
                    commentsEnabled={!post.comments_disabled}
                    canArchive={canDeletePost(post)}
                    onArchive={() => handleDeletePost(post)}
                  />
                </div>
              </div>

              {/* Post text */}
              <div className="mt-5">
                <h3 className="text-base font-semibold leading-6">
                  {post.title}
                </h3>

                <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-muted">
                  {post.content}
                </p>
              </div>

              {/* Image */}
              {post.media_url && post.media_type === "image" && (
                <div className="mt-4 overflow-hidden rounded-xl">
                  <img
                    src={post.media_url}
                    alt={post.title}
                    loading="lazy"
                    className="max-h-[70vh] w-full bg-background object-contain"
                  />
                </div>
              )}

              {/* Video */}
              {post.media_url && post.media_type === "video" && (
                <div className="mt-4 overflow-hidden rounded-xl bg-black">
                  <video
                    src={post.media_url}
                    controls
                    preload="metadata"
                    className="max-h-[70vh] w-full"
                  />
                </div>
              )}

              {/* Footer */}
              <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-theme pt-4 text-xs text-muted">
                {post.is_admin_post && (
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck
                      size={14}
                      className="text-purple-500"
                    />
                    Admin post
                  </span>
                )}

                {post.media_type === "image" && (
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon size={14} />
                    Image
                  </span>
                )}

                {post.media_type === "video" && (
                  <span className="inline-flex items-center gap-1">
                    <Video size={14} />
                    Video
                  </span>
                )}

                {post.comments_disabled && (
                  <span>Comments disabled</span>
                )}

              </div>
            </article>
          ))}
        </div>

        {/* More posts error */}
        {postsError && posts.length > 0 && (
          <p className="mt-4 text-center text-sm text-red-500">
            {postsError}
          </p>
        )}

        {/* Load more */}
        {nextPage && (
          <div className="mt-6 text-center">
            <button
              onClick={loadMorePosts}
              disabled={isLoadingMore}
              className="inline-flex items-center gap-2 rounded-xl border border-theme px-5 py-3 text-sm font-medium transition hover:border-purple-500/40 hover:text-purple-500 disabled:opacity-60"
            >
              {isLoadingMore && (
                <OrnderSpinner size={18} label="Archiving post" className="text-purple-500" />
              )}

              {isLoadingMore ? "Loading..." : "Load more posts"}
            </button>
          </div>
        )}
      </section>
    </main>
  );
}
