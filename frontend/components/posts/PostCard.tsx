
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  BadgeCheck,
  Check,
  Heart,
  MessageCircle,
  Share2,
} from "lucide-react";

import { toggleReaction } from "@/lib/api/posts";
import type {
  ReactionType,
  ReactionSummary,
} from "@/lib/api/types";

const reactions: {
  type: ReactionType;
  emoji: string;
  label: string;
}[] = [
  { type: "love", emoji: "❤️", label: "Love" },
  { type: "me_too", emoji: "🤝", label: "Me Too" },
];

export type PostCardData = {
  id: number | string;
  author: string;
  username?: string;
  avatar?: string;
  anonymous: boolean;
  verified?: boolean;
  category: string;
  content: string;
  time: string;
  likes: number;
  comments: number;
  saved?: boolean;
  reactions?: ReactionSummary;
};

type PostCardProps = {
  post: PostCardData;
  showCategory?: boolean;
  showAuthorLink?: boolean;
};

export default function PostCard({
  post,
  showCategory = true,
  showAuthorLink = true,
}: PostCardProps) {
  const [reactionCounts, setReactionCounts] = useState({
    love: post.reactions?.love ?? 0,
    me_too: post.reactions?.me_too ?? 0,
  });

  const [myReaction, setMyReaction] = useState<ReactionType | null>(
    post.reactions?.mine?.[0] ?? null
  );

  const [reactionLoading, setReactionLoading] = useState(false);
  const [reactionPanelOpen, setReactionPanelOpen] = useState(false);

  const [saved, setSaved] = useState(post.saved ?? false);
  const [shareNotice, setShareNotice] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);

  const contentRef = useRef<HTMLAnchorElement>(null);

  // Profile URL
  const profileUrl =
    post.username
      ? `/user/${post.username.replace(/^@/, "")}`
      : null;

  const canViewProfile =
    showAuthorLink && !post.anonymous && Boolean(profileUrl);

  // Synchronize reactions with the latest server data.
  useEffect(() => {
    setReactionCounts({
      love: post.reactions?.love ?? 0,
      me_too: post.reactions?.me_too ?? 0,
    });

    setMyReaction(post.reactions?.mine?.[0] ?? null);
  }, [
    post.id,
    post.reactions?.love,
    post.reactions?.me_too,
    post.reactions?.mine?.[0],
  ]);

  // Synchronize saved state.
  useEffect(() => {
    setSaved(post.saved ?? false);
  }, [post.id, post.saved]);

  // Detect whether the post exceeds five lines.
  useEffect(() => {
    const element = contentRef.current;

    if (!element) return;

    const checkHeight = () => {
      if (expanded) return;

      setIsClamped(
        element.scrollHeight > element.clientHeight + 1
      );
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
  }, [post.content, expanded]);

  // Share post.
  const handleShare = async () => {
    const url = `${window.location.origin}/post/${post.id}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: "Join this conversation on Tenderr",
          text: post.content.slice(0, 120),
          url,
        });
      } else {
        await navigator.clipboard.writeText(url);
        setShareNotice(true);
        window.setTimeout(() => setShareNotice(false), 2500);
      }
    } catch {
      // Sharing was cancelled or failed.
    }
  };

  // Add, replace or remove a reaction.
  async function handleReaction(type: ReactionType) {
    if (reactionLoading) return;

    const previousReaction = myReaction;
    const previousCounts = { ...reactionCounts };

    const removingReaction = previousReaction === type;

    setReactionCounts((current) => {
      const updated = { ...current };

      if (previousReaction) {
        updated[previousReaction] = Math.max(
          0,
          updated[previousReaction] - 1
        );
      }

      if (!removingReaction) {
        updated[type] += 1;
      }

      return updated;
    });

    setMyReaction(removingReaction ? null : type);
    setReactionLoading(true);

    try {
      await toggleReaction(String(post.id), type);
    } catch (error) {
      setReactionCounts(previousCounts);
      setMyReaction(previousReaction);

      console.error("Could not update reaction:", error);
    } finally {
      setReactionLoading(false);
      setReactionPanelOpen(false);
    }
  }

  const totalReactions =
    reactionCounts.love + reactionCounts.me_too;

  const showVerifiedBadge =
    !post.anonymous && post.verified === true;

  return (
    <article className="rounded-2xl border border-theme bg-surface p-3 shadow-sm transition-all duration-200 hover:border-purple-500/40 hover:shadow-lg hover:shadow-purple-500/5 sm:p-6">

      {/* Author information */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">

          {/* Author avatar */}
          {canViewProfile ? (
            <Link
              href={profileUrl!}
              aria-label={`View ${post.author}'s profile`}
              className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-purple-500 to-purple-700 text-sm font-semibold text-white ring-2 ring-purple-500/20 ring-offset-2 ring-offset-transparent transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 sm:h-11 sm:w-11 sm:text-base"
            >
              {post.avatar ? (
                <img
                  src={post.avatar}
                  alt={post.author}
                  className="h-full w-full object-cover"
                />
              ) : (
                post.author.charAt(0).toUpperCase()
              )}
            </Link>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-purple-500 to-purple-700 text-sm font-semibold text-white ring-2 ring-purple-500/20 ring-offset-2 ring-offset-transparent sm:h-11 sm:w-11 sm:text-base">
              {post.anonymous ? (
                <img
                  src="/anonymous-avatar.png"
                  alt="Anonymous"
                  className="h-full w-full rounded-full object-cover"
                />
              ) : post.avatar ? (
                <img
                  src={post.avatar}
                  alt={post.author}
                  className="h-full w-full object-cover"
                />
              ) : (
                post.author.charAt(0).toUpperCase()
              )}
            </div>
          )}

          {/* Author name and time */}
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              {canViewProfile ? (
                <Link
                  href={profileUrl!}
                  className="truncate text-[13px] font-semibold text-foreground outline-none transition-colors hover:text-purple-500 focus-visible:text-purple-500 sm:text-sm"
                >
                  {post.author}
                </Link>
              ) : (
                <p className="truncate text-[13px] font-semibold text-foreground sm:text-sm">
                  {post.anonymous ? "Anonymous" : post.author}
                </p>
              )}

              {showVerifiedBadge && (
                <BadgeCheck
                  className="h-5 w-5 shrink-0 text-purple-500 [&>path:last-child]:stroke-white"
                  fill="currentColor"
                  aria-label="Verified account"
                />
              )}
            </div>

            <p className="mt-0.5 text-[11px] text-muted sm:text-xs">
              {post.time}
            </p>
          </div>
        </div>

        {/* Category */}
        {showCategory && (
          <Link
            href={`/category/${post.category
              .toLowerCase()
              .replace(/\s+/g, "-")}`}
            className="shrink-0 rounded-full bg-purple-500/10 px-2.5 py-1 text-[10px] font-medium text-purple-500 ring-1 ring-inset ring-purple-500/20 outline-none transition-colors hover:bg-purple-500/20 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:px-3 sm:py-1.5 sm:text-xs"
          >
            {post.category}
          </Link>
        )}
      </div>

      {/* Post content */}
      <Link
        ref={contentRef}
        href={`/post/${post.id}`}
        className="mt-3 block whitespace-pre-wrap break-words text-foreground outline-none transition-colors hover:text-purple-500 focus-visible:text-purple-500 sm:mt-5"
        style={{
          fontSize: "var(--post-font-size, 14px)",
          lineHeight: "var(--post-line-height, 1.65)",
          display: expanded ? "block" : "-webkit-box",
          WebkitLineClamp: expanded ? "unset" : 5,
          WebkitBoxOrient: "vertical",
          overflow: expanded ? "visible" : "hidden",
        }}
      >
        {post.content}
      </Link>

      {/* See more / See less */}
      {(isClamped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((previous) => !previous)}
          aria-expanded={expanded}
          className="mt-2 rounded text-xs font-semibold text-purple-500 outline-none transition-colors hover:text-purple-400 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:text-sm"
        >
          {expanded ? "See less" : "See more"}
        </button>
      )}

      {/* Engagement */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-theme pt-3 sm:mt-5 sm:gap-3">
        <div className="flex items-center gap-0.5 sm:gap-1">

          {/* Reaction selector */}
          <div
            className="relative"
            onMouseEnter={() => setReactionPanelOpen(true)}
            onMouseLeave={() => setReactionPanelOpen(false)}
          >
            <div
              role="group"
              aria-label="Choose a reaction"
              className={`absolute bottom-full left-0 z-30 mb-3 flex items-center gap-1.5 rounded-2xl border border-purple-500/20 bg-surface p-2 shadow-xl shadow-purple-950/15 transition-all duration-200 ${
                reactionPanelOpen
                  ? "visible translate-y-0 scale-100 opacity-100"
                  : "invisible translate-y-2 scale-90 opacity-0"
              }`}
            >
              {reactions.map((reaction) => {
                const active = myReaction === reaction.type;

                return (
                  <button
                    key={reaction.type}
                    type="button"
                    onClick={() => handleReaction(reaction.type)}
                    disabled={reactionLoading}
                    aria-label={reaction.label}
                    aria-pressed={active}
                    title={reaction.label}
                    className={`group flex h-11 w-11 flex-col items-center justify-center rounded-xl transition-all duration-200 hover:-translate-y-1 hover:bg-purple-500/10 active:scale-90 disabled:cursor-wait disabled:opacity-50 sm:h-12 sm:w-12 ${
                      active
                        ? "bg-purple-500/15 ring-1 ring-purple-500/40"
                        : ""
                    }`}
                  >
                    <span className="text-xl transition-transform duration-200 group-hover:scale-125 sm:text-2xl">
                      {reaction.emoji}
                    </span>

                    <span className="mt-0.5 text-[9px] font-medium text-muted">
                      {reaction.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                setReactionPanelOpen((open) => !open)
              }
              aria-label="Choose a reaction"
              aria-expanded={reactionPanelOpen}
              className={`flex items-center gap-1.5 rounded-full px-2.5 py-2 text-[11px] font-medium outline-none transition-all duration-200 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:gap-2 sm:px-3 sm:text-xs ${
                myReaction
                  ? "bg-purple-500/10 text-purple-500"
                  : "text-muted hover:bg-purple-500/10 hover:text-purple-500"
              }`}
            >
              {myReaction ? (
                <span className="text-base leading-none sm:text-lg">
                  {reactions.find(
                    (reaction) => reaction.type === myReaction
                  )?.emoji}
                </span>
              ) : (
                <Heart className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              )}

              {totalReactions}
            </button>
          </div>

          {/* Comments */}
          <Link
            href={`/post/${post.id}`}
            className="flex items-center gap-1.5 rounded-full px-2.5 py-2 text-[11px] font-medium text-muted outline-none transition-colors hover:bg-purple-500/10 hover:text-purple-500 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:gap-2 sm:px-3 sm:text-xs"
          >
            <MessageCircle className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
            {post.comments} comments
          </Link>
        </div>

        {/* Share and save */}
        <div className="flex items-center gap-0.5 sm:gap-1">
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share post"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted outline-none transition-all duration-150 hover:bg-purple-500/10 hover:text-purple-500 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:h-9 sm:w-9"
          >
            <Share2 className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => setSaved(!saved)}
            aria-label={saved ? "Remove saved post" : "Save post"}
            aria-pressed={saved}
            className={`flex h-8 w-8 items-center justify-center rounded-full outline-none transition-all duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60 sm:h-9 sm:w-9 ${
              saved
                ? "bg-purple-500/10 text-purple-500"
                : "text-muted hover:bg-purple-500/10 hover:text-purple-500"
            }`}
          >
            <Bookmark
              className="h-4 w-4 sm:h-[18px] sm:w-[18px]"
              fill={saved ? "currentColor" : "none"}
            />
          </button>
        </div>
      </div>

      {/* Share confirmation */}
      {shareNotice && (
        <p className="mt-3 flex items-center justify-end gap-1.5 text-xs font-medium text-green-500">
          <Check size={14} />
          Link copied to clipboard.
        </p>
      )}
    </article>
  );
}
