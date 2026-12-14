"use client";

import type { ReactNode } from "react";
import type { AuthorInfo } from "@/lib/api/types";
import AuthorChip from "@/components/identity/author-chip";
import RelativeTimestamp from "@/components/ui/RelativeTimestamp";
import PostCardTools, { type PostCardToolsProps } from "./PostCardTools";
import "./PostHeader.css";
import { useStandWith } from "./StandWith";

type Props = Omit<PostCardToolsProps, "standWith"> & {
  author?: AuthorInfo;
  children?: ReactNode;
};

export default function PostHeader({ author, children, authorUsername, ...tools }: Props) {
  const masked = tools.isAnonymous || author?.type === "anonymous";
  const username = masked || tools.isOwnPost ? undefined : author
    ? author.type === "public" && author.clickable ? author.username ?? undefined : undefined
    : authorUsername;
  const standWith = useStandWith(username);
  const supported = standWith.eligible && standWith.active;
  return (
    <div data-post-header data-stand-with={supported || undefined}
      className="relative flex w-full min-w-0 flex-nowrap items-center gap-1.5">
      {author ? (
        <AuthorChip className="min-w-0" author={masked
          ? { type: "anonymous", display: "Anonymous", username: null, avatar_url: null, clickable: false }
          : author} />
      ) : children}
      <RelativeTimestamp value={tools.createdAt} separator className="text-[11px] text-muted sm:text-xs" />
      {supported && <span className="sr-only">You stand with this person</span>}
      <div className="relative z-10 ml-auto shrink-0">
        <PostCardTools key={tools.postId + ":" + (username ?? "")} {...tools} authorUsername={standWith.hasTarget ? username : undefined} standWith={standWith} />
      </div>
    </div>
  );
}
