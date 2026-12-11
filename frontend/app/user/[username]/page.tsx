
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import {
  Lock,
  MessageCircle,
  ArrowLeft,
  Heart,
  Info,
} from "lucide-react";

import CompanionControls from "@/components/companions/companion-controls";
import { getCachedMe, getPublicProfile, toggleStandWith } from "@/lib/api/accounts";
import { getUserPosts } from "@/lib/api/posts";
import { ApiError } from "@/lib/api/errors";

import PostCard from "@/components/posts/PostCard";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import type { PostCardData } from "@/components/posts/PostCard";

import type {
  PublicUserDto,
  PostDto,
} from "@/lib/api/types";

// =====================================================
// TYPES
// =====================================================

type ProfileTab = "posts" | "about";

// =====================================================
// DATE HELPERS
// =====================================================

function formatDate(date: string): string {
  const value = new Date(date);

  if (Number.isNaN(value.getTime())) {
    return "";
  }

  return value.toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatRelativeTime(date: string): string {
  const value = new Date(date);

  if (Number.isNaN(value.getTime())) {
    return "";
  }

  const seconds = Math.floor(
    (Date.now() - value.getTime()) / 1000
  );

  if (seconds < 60) {
    return "Just now";
  }

  const minutes = Math.floor(seconds / 60);

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.floor(minutes / 60);

  if (hours < 24) {
    return `${hours}h ago`;
  }

  const days = Math.floor(hours / 24);

  if (days < 7) {
    return `${days}d ago`;
  }

  const weeks = Math.floor(days / 7);

  if (weeks < 5) {
    return `${weeks}w ago`;
  }

  return formatDate(date);
}

// =====================================================
// CATEGORY HELPER
// =====================================================

function formatCategory(category: string): string {
  return category
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// =====================================================
// POST MAPPER
// =====================================================

function mapPostToCard(post: PostDto): PostCardData {
  const author = post.author_info;

  const isAnonymous =
    post.is_anonymous || author.type === "anonymous";

  const canViewAuthor =
    !isAnonymous &&
    author.type === "public" &&
    author.clickable &&
    Boolean(author.username);

  return {
    id: post.id,

    author: isAnonymous
      ? "Anonymous"
      : author.display || author.username || "Ornder member",

    username: canViewAuthor
      ? author.username ?? undefined
      : undefined,

    avatar: isAnonymous
      ? undefined
      : author.avatar_url ?? undefined,

    anonymous: isAnonymous,

    verified: !isAnonymous && author.is_verified_admin === true,

    category: formatCategory(post.category),

    content: post.content,

    time: formatRelativeTime(post.created_at),
    createdAt: post.created_at,
    isMine: post.is_mine,

    likes: post.reactions.love,

    comments: post.comments_count ?? 0,

    saved: post.is_saved,

    reactions: post.reactions,

    intent: post.intent,

    allowComments: post.allow_comments,
  };
}

// =====================================================
// PROFILE PAGE
// =====================================================

export default function PublicProfilePage() {
  const params = useParams<{ username: string }>();
  const router = useRouter();

  const username = decodeURIComponent(
    params.username || ""
  ).replace(/^@/, "");

  // ---------- Profile state ----------

  const [viewerId, setViewerId] = useState<string>();
  const [user, setUser] = useState<PublicUserDto | null>(null);

  const [posts, setPosts] = useState<PostDto[]>([]);
  const [standBusy, setStandBusy] = useState(false);
  const [standNotice, setStandNotice] = useState("");
  const [standInfoOpen, setStandInfoOpen] = useState(false);


  const [activeTab, setActiveTab] =
    useState<ProfileTab>("posts");

  // ---------- Loading and error state ----------

  const [loading, setLoading] = useState(true);

  const [postsLoading, setPostsLoading] = useState(true);

  const [error, setError] = useState("");

  // =====================================================
  // FETCH PROFILE AND POSTS
  // =====================================================

  useEffect(() => {
    let active = true;

    async function fetchProfile() {
      if (!username) {
        setError("Invalid username.");
        setLoading(false);
        setPostsLoading(false);
        return;
      }

      try {
        setLoading(true);
        setPostsLoading(true);
        setError("");

        // Feed author links can use this legacy route. Send the account
        // owner to the normal profile page instead of the follow view.
        try {
          const me = await getCachedMe();
          if (!active) return;
          setViewerId(me.id);
          if (me.username?.toLowerCase() === username.toLowerCase()) {
            router.replace("/profile");
            return;
          }
        } catch {
          // Keep this public route usable for signed-out visitors.
          if (active) setViewerId(undefined);
        }

        // Fetch public profile.
        const profile = await getPublicProfile(username);

        if (!active) return;

        setUser(profile);

        // Do not request or display posts for private profiles.
        if (profile.is_private) {
          setPosts([]);
          return;
        }

        // Fetch the user's posts.
        const postsResponse = await getUserPosts(
          username,
          1
        );

        if (!active) return;

        // Never display anonymous posts on a public profile.
        const publicPosts = postsResponse.results.filter(
          (post) =>
            !post.is_anonymous &&
            post.author_info.type !== "anonymous"
        );

        setPosts(publicPosts);
      } catch (err) {
        console.error(
          "Unable to load public profile:",
          err
        );

        if (active) {
          setError(
            "We couldn't load this profile. Please try again."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
          setPostsLoading(false);
        }
      }
    }

    fetchProfile();

    return () => {
      active = false;
    };
  }, [username, router]);

  async function handleToggleStandWith() {
    if (!user || standBusy) return;

    const wasStandingWith = user.standing_with ?? false;
    const nextStandingWith = !wasStandingWith;
    setUser((current) => current ? { ...current, standing_with: nextStandingWith } : current);
    setStandNotice("");
    setStandBusy(true);

    try {
      const result = await toggleStandWith(user.username);
      setUser((current) => current ? { ...current, standing_with: result.standing_with } : current);
      setStandNotice(
        result.standing_with
          ? `You're standing with ${displayName}.`
          : `You've stopped standing with ${displayName}.`
      );
    } catch (error) {
      setUser((current) => current ? { ...current, standing_with: wasStandingWith } : current);
      setStandNotice(
        error instanceof ApiError && error.status === 404
          ? "User not found."
          : error instanceof ApiError && error.status === 403
            ? "This action isn't available."
            : "Unable to update Stand with. Please try again."
      );
    } finally {
      setStandBusy(false);
    }
  }

  // =====================================================
  // PROFILE DISPLAY DATA
  // =====================================================

  const displayName =
    user?.display_name ||
    user?.username ||
    username;

  const initials = displayName
    .trim()
    .charAt(0)
    .toUpperCase();

  // =====================================================
  // LOADING STATE
  // =====================================================

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-4xl items-center justify-center">
        <div className="text-center">
          <OrnderSpinner size={40} label="Loading profile" className="mx-auto text-purple-500" />

          <p className="mt-4 text-sm text-gray-400">
            Loading profile...
          </p>
        </div>
      </div>
    );
  }

  // =====================================================
  // ERROR STATE
  // =====================================================

  if (error || !user) {
    return (
      <div className="mx-auto max-w-4xl py-16 text-center">
        <p className="text-sm text-red-400">
          {error || "This profile could not be found."}
        </p>

        <Link
          href="/explore"
          className="mt-5 inline-flex items-center gap-2 text-sm text-purple-400 hover:text-purple-300"
        >
          <ArrowLeft size={16} />
          Back to Explore
        </Link>
      </div>
    );
  }

  // =====================================================
  // MAIN PROFILE UI
  // =====================================================

  return (
    <div className="mx-auto max-w-4xl space-y-6">

      {/* Back navigation */}

      <Link
        href="/explore"
        className="inline-flex items-center gap-2 text-sm text-gray-400 transition hover:text-white"
      >
        <ArrowLeft size={16} />
        Back to Explore
      </Link>

      {/* =================================================
          PROFILE HEADER
      ================================================= */}

      <section className="overflow-hidden rounded-2xl border border-[#2b2038] bg-[#15101e]">

        {/* Cover */}

        <div className="h-32 bg-gradient-to-r from-[#32164f] via-[#54218a] to-[#251239] sm:h-44" />

        <div className="px-5 pb-6 sm:px-8">

          {/* Avatar and verification */}

          <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">

            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[#15101e] bg-purple-600 text-3xl font-bold text-white sm:h-28 sm:w-28">

              {user.avatar_url ? (
                <img
                  src={user.avatar_url}
                  alt={displayName}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials || "U"
              )}

            </div>

            <div className="flex items-center gap-2">

              {user.is_verified_admin && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-purple-500/20 bg-purple-500/10 px-3 py-2 text-xs font-medium text-purple-300">
                  <VerifiedAdminBadge size={15} />
                  Verified
                </span>
              )}

            </div>
          </div>

          {/* User information */}

          <div className="mt-4">

            <div className="flex flex-wrap items-center gap-2">

              <h1 className="text-xl font-bold text-white sm:text-2xl">
                {displayName}
              </h1>

              {user.is_verified_admin && (
                <VerifiedAdminBadge size={19} />
              )}

            </div>

            <p className="mt-1 text-sm text-gray-500">
              @{user.username}
            </p>

            <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-7 text-gray-400">
              {user.bio || "This user hasn't added a bio yet."}
            </p>

            {!user.is_private && !user.has_blocked_me && !user.blocked_by_me && (
              <div className="mt-4">
                <div className="relative flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStandInfoOpen((open) => !open)}
                    aria-label="About Stand With"
                    aria-expanded={standInfoOpen}
                    className="rounded-full p-1.5 text-gray-400 transition hover:bg-purple-500/10 hover:text-purple-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                  >
                    <Info size={15} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleStandWith()}
                    disabled={standBusy}
                    aria-pressed={user.standing_with ?? false}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60 ${
                      user.standing_with
                        ? "border-purple-600 bg-purple-600 text-white"
                        : "border-purple-500/40 bg-purple-500/5 text-purple-300 hover:bg-purple-500/10"
                    }`}
                  >
                    <Heart size={17} fill={user.standing_with ? "currentColor" : "none"} aria-hidden="true" />
                    {user.standing_with ? "Standing with" : "Stand with"}
                  </button>
                  {standInfoOpen && (
                    <p className="absolute left-0 top-full z-20 mt-2 w-64 rounded-xl border border-[#49345e] bg-[#1d1629] p-3 text-xs leading-5 text-gray-300 shadow-xl">
                      Stand With is a private bookmark of care. Only you can see it; this person will not be notified.
                    </p>
                  )}
                </div>
                {standNotice && (
                  <p role="status" className="mt-2 text-xs text-gray-400">
                    {standNotice}
                  </p>
                )}
              </div>
            )}

            {viewerId && viewerId !== user.id && !user.has_blocked_me && !user.blocked_by_me && (
              <div className="mt-4">
                <CompanionControls key={user.id} username={user.username} relationship={user.companion_status} />
              </div>
            )}

            {/* Private account notice */}

            {user.is_private && (
              <div className="mt-5 flex items-center gap-2 rounded-xl border border-[#49345e] bg-[#1d1629] p-3 text-sm text-gray-300">
                <Lock
                  size={16}
                  className="text-purple-400"
                />

                This account is private.
              </div>
            )}

          </div>

        </div>
      </section>

      {/* =================================================
          PROFILE TABS
      ================================================= */}

      <div className="flex gap-6 border-b border-[#2b2038]">

        <button
          type="button"
          onClick={() => setActiveTab("posts")}
          className={`border-b-2 px-2 pb-4 text-sm font-semibold transition ${
            activeTab === "posts"
              ? "border-purple-500 text-purple-400"
              : "border-transparent text-gray-500 hover:text-white"
          }`}
        >
          Posts
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("about")}
          className={`border-b-2 px-2 pb-4 text-sm font-semibold transition ${
            activeTab === "about"
              ? "border-purple-500 text-purple-400"
              : "border-transparent text-gray-500 hover:text-white"
          }`}
        >
          About
        </button>

      </div>

      {/* =================================================
          POSTS TAB
      ================================================= */}

      {activeTab === "posts" && (

        <div className="space-y-4">

          {user.is_private ? (

            <div className="rounded-2xl border border-[#2b2038] bg-[#15101e] px-5 py-12 text-center">

              <Lock
                size={28}
                className="mx-auto text-purple-400"
              />

              <h2 className="mt-4 font-semibold text-white">
                This account is private
              </h2>

              <p className="mt-2 text-sm text-gray-500">
                Posts from this account aren&apos;t publicly available.
              </p>

            </div>

          ) : postsLoading ? (

            <div className="py-12 text-center text-sm text-gray-500">
              Loading posts...
            </div>

          ) : posts.length === 0 ? (

            <div className="rounded-2xl border border-[#2b2038] bg-[#15101e] px-5 py-12 text-center">

              <MessageCircle
                size={28}
                className="mx-auto text-gray-500"
              />

              <h2 className="mt-4 font-semibold text-white">
                No posts yet
              </h2>

              <p className="mt-2 text-sm text-gray-500">
                This user hasn&apos;t shared any public posts yet.
              </p>

            </div>

          ) : (

            posts.map((post) => (
              <div key={post.id} className="space-y-2">

                <PostCard
                  post={mapPostToCard(post)}
                  showCategory
                  showAuthorLink
                />

                <p className="px-2 text-[11px] text-gray-500">
                  Published {formatDate(post.created_at)}
                </p>

              </div>
            ))

          )}

        </div>

      )}

      {/* =================================================
          ABOUT TAB
      ================================================= */}

      {activeTab === "about" && (

        <section className="rounded-2xl border border-[#2b2038] bg-[#15101e] p-5 sm:p-7">

          <h2 className="text-base font-bold text-white">
            About {displayName}
          </h2>

          <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-gray-400">
            {user.bio || "This user hasn't added a bio yet."}
          </p>

          <div className="mt-6 space-y-4 border-t border-[#2b2038] pt-5">

            <div>
              <p className="text-xs text-gray-500">
                Username
              </p>

              <p className="mt-1 text-sm text-gray-300">
                @{user.username}
              </p>
            </div>

            <div>
              <p className="text-xs text-gray-500">
                Account visibility
              </p>

              <p className="mt-1 text-sm text-gray-300">
                {user.is_private ? "Private" : "Public"}
              </p>
            </div>

          </div>

        </section>

      )}

    </div>
  );
}
