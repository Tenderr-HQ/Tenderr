import type { PostDto } from "@/lib/api/types";
import type { PostCardData } from "@/components/posts/PostCard";

const categoryLabels: Record<string, string> = {
  love: "Love",
  life: "Life",
  mental_health: "Mental Wellbeing",
  family: "Family",
  career: "Career",
  education: "Education",
  lifestyle: "Lifestyle",
  relationship: "Relationship",
};

export function mapPostToCardData(post: PostDto): PostCardData {
  const author = post.author_info;
  const anonymous = post.is_anonymous || author.type === "anonymous";
  const displayDate = new Date(post.created_at).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return {
    id: post.id,
    author: anonymous ? "Anonymous" : author.display || "Ornder member",
    username:
      !anonymous && author.type === "public" && author.clickable
        ? author.username ?? undefined
        : undefined,
    avatar: anonymous ? undefined : author.avatar_url ?? undefined,
    anonymous,
    verified: !anonymous && author.is_verified_admin === true,
    isMine: post.is_mine,
    category: categoryLabels[post.category] ?? post.category.replaceAll("_", " "),
    intent: post.intent,
    allowComments: post.allow_comments,
    content: post.content,
    time: displayDate,
    createdAt: post.created_at,
    likes: post.reactions.love + post.reactions.me_too,
    comments: post.comments_count ?? 0,
    saved: post.is_saved,
    reactions: post.reactions,
  };
}
