
"use client";

import { reportFailure } from "@/lib/toast";


import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import {
  Lock,
  MessageCircle,
  ArrowLeft,
} from "lucide-react";

import CompanionControls from "@/components/companions/companion-controls";
import { getCachedMe, getPublicProfile } from "@/lib/api/accounts";
import { getUserPosts } from "@/lib/api/posts";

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
        reportFailure(setError, "Invalid username.");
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
          reportFailure(setError,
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
        <button className="mr-4 underline" onClick={() => window.location.reload()}>Try again</button>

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
          <CompanionControls key={user.id} username={user.username} relationship={user.companion_status} />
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
