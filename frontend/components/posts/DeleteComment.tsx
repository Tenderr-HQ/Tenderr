"use client";

import ConfirmMutation from "@/components/ConfirmMutation";
import { deleteComment } from "@/lib/api/posts";
import type { CommentDto, MeDto } from "@/lib/api/types";

export default function DeleteComment({ comment, viewer, ownPost, removed, disabled }: {
  comment: CommentDto;
  viewer: MeDto | null;
  ownPost: boolean;
  removed: () => void;
  disabled?: boolean;
}) {
  const namedOwner = !comment.is_anonymous && comment.author_info?.type === "public" &&
    !!viewer?.username && viewer.username === comment.author_info.username;
  const allowed = comment.can_delete ?? (ownPost || viewer?.is_staff === true ||
    (comment.is_mine ?? namedOwner));
  if (!allowed) return null;
  return <ConfirmMutation disabled={disabled} action={comment.parent ? "Delete reply" : "Delete comment"}
    title={comment.parent ? "Delete this reply?" : "Delete this comment?"}
    description={comment.parent ? "This reply will be removed." : "This comment and all its replies will be removed."}
    run={async () => {
      await deleteComment(comment.id);
      removed();
    }} />;
}
