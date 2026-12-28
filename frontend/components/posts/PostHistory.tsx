import type { PostDto } from "@/lib/api/types";
import PostCard from "./PostCard";
import { mapPostToCardData } from "./post-card-utils";
import { useRemovedPosts } from "@/lib/api/removed-posts";

export default function PostHistory({ post, onArchived }: { post: PostDto; onArchived: () => void }) {
  const removed = useRemovedPosts();
  if (post.is_removed || post.status === "removed" || removed.has(post.id)) {
    return <p className="text-sm text-muted">Deleted post</p>;
  }
  return <div>
    {post.is_removed === undefined &&
      <p className="mb-2 text-xs text-muted">Post history &middot; Publication status unavailable</p>}
    <PostCard historyOnly={post.is_removed === undefined || (!!post.status && post.status !== "approved")} post={mapPostToCardData(post)} onArchived={onArchived} />
  </div>;
}
