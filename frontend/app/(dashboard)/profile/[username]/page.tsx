
"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { LockKeyhole, MessageCircle } from "lucide-react";

import {
  cancelCompanionRequest,
  getPublicProfile,
  respondToCompanion,
} from "@/lib/api/accounts";
import { getFeed } from "@/lib/api/posts";

import type { PublicUserDto, PostDto } from "@/lib/api/types";
import PostCard, { type PostCardData } from "@/components/posts/PostCard";
import VerifiedAdminBadge from "@/components/identity/VerifiedAdminBadge";

function formatPostDate(date: string) {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsedDate);
}

function formatCategory(category: string) {
  return category
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function mapPostToCard(post: PostDto): PostCardData {
  const anonymous = post.is_anonymous;

  return {
    id: post.id,
    author: anonymous
      ? "Anonymous"
      : post.author_info.display,
    username: anonymous
      ? undefined
      : post.author_info.username ?? undefined,
    avatar: anonymous
      ? undefined
      : post.author_info.avatar_url ?? undefined,
    anonymous,
    verified: !anonymous && post.author_info.is_admin === true,
    category: formatCategory(post.category),
    content: post.content,
    time: formatPostDate(post.created_at),
    createdAt: post.created_at,
    isMine: post.is_mine,
    likes: post.reactions.love + post.reactions.me_too,
    comments: post.comments_count ?? 0,
    saved: post.is_saved,
    reactions: post.reactions,

    // Required PostCardData properties
    intent: post.intent,
    allowComments: post.allow_comments,
  };
}

export default function PublicProfilePage() {
  const params = useParams();
  const username = params.username as string;

  const [profile, setProfile] = useState<PublicUserDto | null>(null);
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [postsLoading, setPostsLoading] = useState(false);
  const [error, setError] = useState("");
  const [companionAction, setCompanionAction] = useState<"accept" | "decline" | "cancel" | null>(null);
  const [companionError, setCompanionError] = useState("");
  const [companionNotice, setCompanionNotice] = useState("");

  async function handleCompanionAction(action: "accept" | "decline" | "cancel") {
    const relationship = profile?.companion_status;
    if (
      !relationship ||
      relationship.status !== "pending" ||
      (action === "cancel" ? !relationship.initiated_by_me : relationship.initiated_by_me)
    ) {
      return;
    }

    setCompanionAction(action);
    setCompanionError("");
    setCompanionNotice("");

    try {
      if (action === "cancel") {
        await cancelCompanionRequest(relationship.id);
        setProfile((current) => current ? { ...current, companion_status: null } : current);
        setCompanionNotice("Companion request canceled.");
        return;
      }

      await respondToCompanion(relationship.id, action);
      setProfile((current) => current ? {
        ...current,
        companion_status: {
          ...relationship,
          status: action === "accept" ? "accepted" : "declined",
        },
      } : current);
    } catch {
      setCompanionError("We couldn't update this companion request. Please try again.");
    } finally {
      setCompanionAction(null);
    }
  }

  useEffect(() => {
    if (!username) return;

    let cancelled = false;

    async function fetchProfile() {
      try {
        setLoading(true);
        setError("");

        const profileData = await getPublicProfile(username);

        if (cancelled) return;

        setProfile(profileData);

        // Do not fetch or display posts for a restricted profile.
        if (profileData.is_private) {
          setPosts([]);
          return;
        }

        setPostsLoading(true);

        const feedData = await getFeed({
          tab: "latest",
          page: 1,
        });

        if (cancelled) return;

        const userPosts = feedData.results.filter(
          (post) =>
            !post.is_anonymous &&
            post.author_info.username?.toLowerCase() ===
              username.toLowerCase()
        );

        setPosts(userPosts);
      } catch (err) {
        if (cancelled) return;

        console.error("Failed to load public profile:", err);
        setError("We couldn't load this profile. Please try again.");
      } finally {
        if (!cancelled) {
          setLoading(false);
          setPostsLoading(false);
        }
      }
    }

    fetchProfile();

    return () => {
      cancelled = true;
    };
  }, [username]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-muted">Loading profile...</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
        <h2 className="text-xl font-semibold text-foreground">
          Profile unavailable
        </h2>

        <p className="text-sm text-muted">
          {error || "This profile could not be found."}
        </p>

        <Link
          href="/home"
          className="text-sm font-medium text-purple-500 hover:text-purple-400"
        >
          Back to home
        </Link>
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Profile card */}
      <section className="overflow-hidden rounded-2xl border border-theme bg-surface shadow-sm">
        {/* Profile banner */}
        <div className="h-32 bg-gradient-to-r from-purple-950 via-purple-800 to-indigo-950 sm:h-44" />

        <div className="px-5 pb-7 sm:px-8">
          {/* Avatar */}
          <div className="-mt-14 mb-5 flex items-end sm:-mt-16">
            {profile.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={`${profile.display_name}'s profile picture`}
                className="h-28 w-28 rounded-full border-4 border-surface bg-surface object-cover sm:h-32 sm:w-32"
              />
            ) : (
              <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-surface bg-purple-900 text-3xl font-bold text-white sm:h-32 sm:w-32">
                {profile.display_name?.charAt(0)?.toUpperCase() || "?"}
              </div>
            )}
          </div>

          {/* Profile information */}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-foreground">
                {profile.display_name}
              </h1>

              {profile.is_verified_admin && (
                <VerifiedAdminBadge />
              )}
            </div>

            <p className="mt-1 text-sm text-muted">
              @{profile.username}
            </p>

            {profile.bio ? (
              <p className="mt-5 max-w-xl whitespace-pre-wrap text-sm leading-7 text-foreground">
                {profile.bio}
              </p>
            ) : (
              <p className="mt-5 text-sm italic text-muted">
                No bio yet.
              </p>
            )}
          </div>

          {/* Private profile notice */}
          {profile.is_private && (
            <div className="mt-7 flex gap-3 rounded-xl border border-theme bg-background p-4">
              <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-purple-500" />

              <div>
                <h2 className="font-semibold text-foreground">
                  This account is private
                </h2>

                <p className="mt-1 text-sm leading-6 text-muted">
                  This user&apos;s profile activity is not available to you.
                </p>
              </div>
            </div>
          )}

          {!profile.is_private && (profile.companion_status || companionNotice) && (
            <div className="mt-6 rounded-xl border border-theme bg-background p-4">
              {companionNotice ? (
                <p role="status" className="text-sm font-medium text-muted">{companionNotice}</p>
              ) : profile.companion_status?.status === "accepted" ? (
                <p className="text-sm font-medium text-purple-500">You are companions</p>
              ) : profile.companion_status?.status === "pending" && profile.companion_status.initiated_by_me ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm font-medium text-muted">Companion request sent</p>
                  <button
                    type="button"
                    onClick={() => void handleCompanionAction("cancel")}
                    disabled={companionAction !== null}
                    className="rounded-lg border border-theme px-4 py-2 text-sm font-semibold text-muted transition hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {companionAction === "cancel" ? "Canceling..." : "Cancel request"}
                  </button>
                </div>
              ) : profile.companion_status?.status === "pending" ? (
                <div>
                  <p className="text-sm font-medium text-foreground">This person sent you a companion request</p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => void handleCompanionAction("accept")}
                      disabled={companionAction !== null}
                      className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {companionAction === "accept" ? "Accepting..." : "Accept Companion Request"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCompanionAction("decline")}
                      disabled={companionAction !== null}
                      className="rounded-lg border border-theme px-4 py-2 text-sm font-semibold text-muted transition hover:bg-surface-elevated disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {companionAction === "decline" ? "Declining..." : "Decline"}
                    </button>
                  </div>
                </div>
              ) : profile.companion_status ? (
                <p className="text-sm text-muted">Companion request declined</p>
              ) : null}
              {companionError && (
                <p role="alert" className="mt-2 text-sm text-red-500">
                  {companionError}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* User posts */}
      {!profile.is_private && (
        <section className="mt-8">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-foreground">
                Posts
              </h2>

              <p className="mt-1 text-xs text-muted">
                Posts shared by @{profile.username}
              </p>
            </div>

            <span className="rounded-full bg-purple-500/10 px-3 py-1 text-xs font-semibold text-purple-500">
              {posts.length} {posts.length === 1 ? "Post" : "Posts"}
            </span>
          </div>

          {postsLoading ? (
            <div className="rounded-2xl border border-theme bg-surface p-8 text-center">
              <p className="text-sm text-muted">
                Loading posts...
              </p>
            </div>
          ) : posts.length > 0 ? (
            <div className="space-y-4">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={mapPostToCard(post)}
                  showCategory
                  showAuthorLink={false}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-theme bg-surface px-5 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-purple-500/10">
                <MessageCircle className="h-6 w-6 text-purple-500" />
              </div>

              <h3 className="mt-4 font-semibold text-foreground">
                No posts yet
              </h3>

              <p className="mt-1 text-sm text-muted">
                There are no visible posts from this user in the latest feed.
              </p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
