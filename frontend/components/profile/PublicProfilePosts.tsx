"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import PostCard from "@/components/posts/PostCard";
import { mapPostToCardData } from "@/components/posts/post-card-utils";
import { getFeed, getPost } from "@/lib/api/posts";
import type { PostDto } from "@/lib/api/types";

function belongsToProfile(post: PostDto, username: string) {
  const author = post?.author_info;
  return post?.is_anonymous === false && post.is_mine === false &&
    author?.type === "public" && author.clickable === true && author.username === username &&
    (!("status" in post) || post.status === "approved") &&
    (!("visibility" in post) || post.visibility === "public") &&
    !["is_removed", "is_deleted", "is_archived", "is_draft", "is_restricted", "is_private"]
      .some(flag => Reflect.get(post, flag));
}

// Temporary until Django provides an author-scoped list. Only inspect one page
// per action. Feed rows omit is_removed, so never render them directly.
async function loadPage(username: string, page: number, seen: Set<string>, signal: AbortSignal) {
  const data = await getFeed({ tab: "for_you", page }, signal);
  if (!Array.isArray(data.results) || !(data.next === null || typeof data.next === "string")) {
    throw new Error("Invalid post page");
  }
  const posts: PostDto[] = [];
  for (const item of data.results) {
    if (!belongsToProfile(item, username) || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    signal.throwIfAborted();
    try {
      const post = await getPost(item.id, signal);
      if (post.id === item.id && belongsToProfile(post, username)) {
        if (!post.reactions || typeof post.content !== "string" || !Number.isFinite(Date.parse(post.created_at))) {
          throw new Error("Invalid post");
        }
        posts.push(post);
      }
    } catch (error) {
      if ((error as { status?: number })?.status !== 404) throw error;
    }
  }
  return { posts, more: Boolean(data.next) };
}

export default function PublicProfilePosts({ username }: { username: string }) {
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"loading" | "error" | "more" | "done">("loading");
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (status !== "loading") return;
    const controller = new AbortController();
    const ids = new Set(seen.current);
    loadPage(username, page, ids, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      seen.current = ids;
      setPosts(previous => [...previous, ...result.posts].sort(
        (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)
      ));
      setStatus(result.more ? "more" : "done");
    }).catch(() => {
      if (!controller.signal.aborted) setStatus("error");
    });
    return () => controller.abort();
  }, [username, page, status]);

  return (
    <div className="space-y-4" aria-busy={status === "loading"}>
      {posts.map(post => (
        <div key={post.id}>
          <PostCard post={mapPostToCardData(post)} showCategory showAuthorLink />
          <Link href={`/post/${encodeURIComponent(post.id)}`} prefetch={false}
            className="mt-1 inline-block px-3 py-2 text-sm text-muted underline">
            Open post
          </Link>
        </div>
      ))}
      <div className="py-4 text-center text-sm text-muted" aria-live="polite">
        {status === "loading" && "Loading posts..."}
        {status === "error" && <p role="alert">We couldn&apos;t load these posts.</p>}
        {!posts.length && status === "done" && "No public posts available."}
        {!posts.length && status === "more" && <p>No matching posts on these pages.</p>}
        {(status === "more" || status === "error") && (
          <button className="mt-2 rounded-full border border-theme bg-surface px-5 py-3 text-foreground"
            onClick={() => {
              if (status === "more") setPage(page + 1);
              setStatus("loading");
            }}>
            {status === "more" ? "Check older posts" : "Retry posts"}
          </button>
        )}
      </div>
    </div>
  );
}
