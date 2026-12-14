
"use client";

import { toast } from "sonner";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import {
  Lock,
  MessageCircle,
  ArrowLeft,
  Heart,
} from "lucide-react";

import CompanionControls from "@/components/companions/companion-controls";
import { getCachedMe, getPublicProfile, toggleStandWith } from "@/lib/api/accounts";
import { getUserPosts } from "@/lib/api/posts";
import { ApiError } from "@/lib/api/errors";

import PostCard from "@/components/posts/PostCard";
import ProfileHeader, { ProfileNavigation } from "@/components/profile/ProfileHeader";
import OrnderSpinner from "@/components/ui/OrnderSpinner";
import type { PostCardData } from "@/components/posts/PostCard";

import type {
  PublicUserDto,
  PostDto,
} from "@/lib/api/types";

// =====================================================
// TYPES
// =====================================================

const profileSections = ["Posts", "About"] as const;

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


  const [activeTab, setActiveTab] =
    useState<(typeof profileSections)[number]>("Posts");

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
    if (!viewerId || !user || standBusy) return;

    const wasStandingWith = user.standing_with ?? false;
    const nextStandingWith = !wasStandingWith;
    setUser((current) => current ? { ...current, standing_with: nextStandingWith } : current);
    setStandNotice("");
    setStandBusy(true);

    try {
      const result = await toggleStandWith(user.username);
      toast.success(result.standing_with ? `You now stand with @${user.username}.` : `You no longer stand with @${user.username}.`);
      setUser((current) => current ? { ...current, standing_with: result.standing_with } : current);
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
    <div className="mx-auto max-w-4xl space-y-5 text-foreground">

      {/* Back navigation */}

      <Link
        href="/explore"
        className="inline-flex items-center gap-2 text-sm text-muted transition hover:text-foreground"
      >
        <ArrowLeft size={16} />
        Back to Explore
      </Link>

      <ProfileHeader
        name={displayName}
        username={user.username}
        avatarUrl={user.avatar_url}
        bio={user.bio}
        verified={user.is_verified_admin}
        actions={viewerId && viewerId !== user.id && !user.has_blocked_me && !user.blocked_by_me ? (
          <>
            <div className="flex flex-wrap items-start gap-2 sm:justify-end">
              <CompanionControls key={user.id} username={user.username} relationship={user.companion_status} />
              {!user.is_private && (
                <button
                  type="button"
                  onClick={() => void handleToggleStandWith()}
                  disabled={standBusy}
                  aria-pressed={user.standing_with ?? false}
                  aria-label="Stand with this person"
                  title={user.standing_with ? "Stop standing with this person (private)" : "Stand with this person (private)"}
                  className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-theme px-2.5 text-sm font-medium text-muted transition hover:border-purple-500/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-500 disabled:opacity-60"
                >
                  <Heart size={16} className={user.standing_with ? "text-purple-500" : undefined} fill={user.standing_with ? "currentColor" : "none"} aria-hidden="true" />
                  {!user.standing_with && <span>Stand with</span>}
                </button>
              )}
            </div>
            {standNotice && <p role="alert" className="mt-2 text-xs text-muted sm:text-right">{standNotice}</p>}
          </>
        ) : undefined}
        details={user.is_private ? (
          <span className="inline-flex items-center gap-1.5">
            <Lock size={15} aria-hidden="true" /> Private profile
          </span>
        ) : undefined}
        navigation={<ProfileNavigation items={profileSections} active={activeTab} onChange={setActiveTab} />}
      />

      {/* =================================================
          POSTS TAB
      ================================================= */}

      {activeTab === "Posts" && (

        <div className="space-y-4">

          {user.is_private ? (

            <div className="rounded-2xl border border-theme bg-surface px-5 py-12 text-center">

              <Lock
                size={28}
                className="mx-auto text-purple-400"
              />

              <h2 className="mt-4 font-semibold text-foreground">
                This account is private
              </h2>

              <p className="mt-2 text-sm text-muted">
                Posts from this account aren&apos;t publicly available.
              </p>

            </div>

          ) : postsLoading ? (

            <div className="py-12 text-center text-sm text-muted">
              Loading posts...
            </div>

          ) : posts.length === 0 ? (

            <div className="rounded-2xl border border-theme bg-surface px-5 py-12 text-center">

              <MessageCircle
                size={28}
                className="mx-auto text-muted"
              />

              <h2 className="mt-4 font-semibold text-foreground">
                No posts yet
              </h2>

              <p className="mt-2 text-sm text-muted">
                This user hasn&apos;t shared any public posts yet.
              </p>

            </div>

          ) : (

            posts.map((post) => (
              <PostCard
                key={post.id}
                post={mapPostToCard(post)}
                showCategory
                showAuthorLink
              />
            ))

          )}

        </div>

      )}

      {/* =================================================
          ABOUT TAB
      ================================================= */}

      {activeTab === "About" && (

        <section className="rounded-2xl border border-theme bg-surface p-5 sm:p-7">

          <h2 className="text-base font-bold text-foreground">
            About {displayName}
          </h2>

          <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-muted">
            {user.bio || "This user hasn't added a bio yet."}
          </p>

          <div className="mt-6 space-y-4 border-t border-theme pt-5">

            <div>
              <p className="text-xs text-muted">
                Username
              </p>

              <p className="mt-1 text-sm text-muted">
                @{user.username}
              </p>
            </div>

            <div>
              <p className="text-xs text-muted">
                Account visibility
              </p>

              <p className="mt-1 text-sm text-muted">
                {user.is_private ? "Private" : "Public"}
              </p>
            </div>

          </div>

        </section>

      )}

    </div>
  );
}
