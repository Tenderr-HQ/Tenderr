
"use client";

import { useState } from "react";
import Link from "next/link";
import { Bookmark, Check, Heart, MessageCircle, Share2 } from "lucide-react";

export type PostCardData = {
  id: number | string;
  author: string;
  username?: string;
  avatar?: string;
  anonymous: boolean;
  category: string;
  content: string;
  time: string;
  likes: number;
  comments: number;
  saved?: boolean;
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
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(post.saved ?? false);
  const [shareNotice, setShareNotice] = useState(false);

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
      // The user cancelled sharing or sharing failed.
    }
  };

  return (
    <article className="rounded-2xl border border-theme bg-surface p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-purple-500/40 hover:shadow-lg hover:shadow-purple-500/5 sm:p-6">
      {/* Author information */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-purple-900 ring-2 ring-purple-500/20 ring-offset-2 ring-offset-transparent">
            {post.anonymous ? (
              <img
                src="/anonymous-avatar.png"
                alt="Anonymous avatar"
                className="h-full w-full object-cover"
              />
            ) : post.avatar ? (
              <img
                src={post.avatar}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-base font-semibold text-white">
                {post.author.charAt(0).toUpperCase()}
              </span>
            )}
          </div>

          <div className="min-w-0">
            {showAuthorLink && !post.anonymous && post.username ? (
              <Link
                href={`/user/${post.username.replace(/^@/, "")}`}
                className="block truncate text-sm font-semibold text-foreground outline-none transition-colors hover:text-purple-500 focus-visible:text-purple-500"
              >
                {post.author}
              </Link>
            ) : (
              <p className="truncate text-sm font-semibold text-foreground">
                {post.anonymous ? "Anonymous" : post.author}
              </p>
            )}

            <p className="mt-0.5 text-xs text-muted">{post.time}</p>
          </div>
        </div>

        {showCategory && (
          <Link
            href={`/category/${post.category.toLowerCase().replace(/\s+/g, "-")}`}
            className="shrink-0 rounded-full bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-500 ring-1 ring-inset ring-purple-500/20 outline-none transition-colors hover:bg-purple-500/20 focus-visible:ring-2 focus-visible:ring-purple-500/60"
          >
            {post.category}
          </Link>
        )}
      </div>

      {/* Post content */}
      <Link
        href={`/post/${post.id}`}
        className="mt-5 block text-[15px] leading-7 text-foreground outline-none transition-colors hover:text-purple-500 focus-visible:text-purple-500"
      >
        {post.content}
      </Link>

      {/* Engagement */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-theme pt-3">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setLiked(!liked)}
            aria-label={liked ? "Unlike post" : "Like post"}
            aria-pressed={liked}
            className={`flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium outline-none transition-all duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60 ${
              liked
                ? "bg-purple-500/10 text-purple-500"
                : "text-muted hover:bg-purple-500/10 hover:text-purple-500"
            }`}
          >
            <Heart
              className="h-[18px] w-[18px]"
              fill={liked ? "currentColor" : "none"}
            />
            {post.likes + (liked ? 1 : 0)}
          </button>

          <Link
            href={`/post/${post.id}`}
            className="flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium text-muted outline-none transition-colors hover:bg-purple-500/10 hover:text-purple-500 focus-visible:ring-2 focus-visible:ring-purple-500/60"
          >
            <MessageCircle className="h-[18px] w-[18px]" />
            {post.comments} comments
          </Link>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={handleShare}
            aria-label="Share post"
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted outline-none transition-all duration-150 hover:bg-purple-500/10 hover:text-purple-500 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60"
          >
            <Share2 className="h-[18px] w-[18px]" />
          </button>

          <button
            onClick={() => setSaved(!saved)}
            aria-label={saved ? "Remove saved post" : "Save post"}
            aria-pressed={saved}
            className={`flex h-9 w-9 items-center justify-center rounded-full outline-none transition-all duration-150 active:scale-95 focus-visible:ring-2 focus-visible:ring-purple-500/60 ${
              saved
                ? "bg-purple-500/10 text-purple-500"
                : "text-muted hover:bg-purple-500/10 hover:text-purple-500"
            }`}
          >
            <Bookmark
              className="h-[18px] w-[18px]"
              fill={saved ? "currentColor" : "none"}
            />
          </button>
        </div>
      </div>

      {shareNotice && (
        <p className="mt-3 flex items-center justify-end gap-1.5 text-xs font-medium text-green-500">
          <Check size={14} />
          Link copied to clipboard.
        </p>
      )}
    </article>
  );
}