"use client";

import ConfirmMutation from "@/components/ConfirmMutation";
import { RelationshipBadge } from "@/components/identity/UnityBadge";
import { toast } from "@/lib/toast";

import { useCallback, useRef, useState } from "react";
import { FileText, PenLine } from "lucide-react";
import Link from "next/link";
import { getPublicProfile } from "@/lib/api/accounts";
import { communityError, getCommunityHub, createCommunityPostComment, getCommunityPost, getCommunityPostComments, getCommunityPostsV2, getCommunityV2, getNextCommunityPage, canReview, isCommunityModerator, visiblePost, deleteCommunityComment, removeCommunityComment, warnCommunityMember } from "@/lib/api/communities-v2";
import type { CommunityCommentDto, CommunityKind, CommunityPostV2 } from "@/lib/api/communities-v2";
import { ApiError } from "@/lib/api/errors";
import { CommunityIcon, findCommunities } from "./hub";
import { ArticleBody } from "./article-body";
import { button, CommunityAuthor, CommunityPostHeader, CommunityMedia, ConfirmAction, Engagement, Feedback, input, Loading, panel, primary, usePaged, useRequest, warningRule } from "./shared";

async function loadPost(id: string, slug?: string, kind?: CommunityKind, communityId?: string) {
  let post: CommunityPostV2 | undefined;
  try { post = await getCommunityPost(id); }
  catch (error) {
    if (!(error instanceof ApiError) || ![404, 405, 501].includes(error.status)) throw error;
    if (!kind || (!slug && !communityId)) {
      // Bare links can still resolve a public item present in the current hub.
      const hub = await getCommunityHub();
      const match = [...hub.random_posts, ...hub.trending_articles].find(item => item.id === id && item.status === "approved");
      if (!match) throw error;
      kind = match.kind;
      communityId = match.community;
    }
    if (!slug && communityId) slug = (await findCommunities(new Set([communityId]))).get(communityId)?.slug;
    if (!slug) throw error;
    // Older API deployments expose the same DTO on the community feed.
    let page = await getCommunityPostsV2(slug, kind);
    while (true) {
      post = page.results.find(item => item.id === id && item.kind === kind);
      if (post || !page.next) break;
      page = await getNextCommunityPage<CommunityPostV2>(page.next, `communities/${slug}/posts/`);
    }
    if (!post) throw error;
  }
  const communitySlug = slug || (await findCommunities(new Set([post.community]))).get(post.community)?.slug;
  if (!communitySlug) throw new ApiError({ status: 404, message: "Community not found." });
  const community = await getCommunityV2(communitySlug);
  if (post.id !== id || !visiblePost(community, post)) {
    throw new ApiError({ status: 404, message: "Content not found." });
  }
  return { post, community };
}

export default function CommunityPostDetail({ id, slug, kind, communityId }: { id: string; slug?: string; kind?: CommunityKind; communityId?: string }) {
  const load = useCallback(() => loadPost(id, slug, kind, communityId), [id, slug, kind, communityId]);
  const result = useRequest(load, "This content could not be found or is currently unavailable.");
  const [warning, setWarning] = useState(false);
  const back = result.data?.community.slug ?? slug;
  const href = back ? `/communities/${encodeURIComponent(back)}` : "/communities";
  return <main className="mx-auto max-w-3xl space-y-5 pb-12 text-foreground">
    <Link href={href} className="text-sm text-muted hover:text-purple-500">← {back ? "Back to community" : "Communities"}</Link>
    {result.error && <Feedback error={result.error} retry={result.refresh} />}
    {!result.error && !result.data && <Loading />}
    {result.data && (() => {
      const { post, community } = result.data;
      const canModerate = canReview(community, post);
      const username = !post.is_anonymous && post.author_info.type === "public" && post.author_info.clickable ? post.author_info.username : null;
      return <>
        <article className={`${panel} space-y-5`}>
          <header className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <Link href={href} className="inline-flex items-center gap-2 font-semibold hover:text-purple-500"><CommunityIcon community={community} />{community.name}</Link>
              <span className="inline-flex items-center gap-1 rounded-full bg-purple-500/10 px-3 py-1 font-semibold capitalize text-purple-500">{post.kind === "article" ? <FileText size={15} /> : <PenLine size={15} />}{post.kind}</span>
              {canModerate && <span className="capitalize text-muted">{post.status}</span>}
            </div>
            {post.kind === "article" && <h1 className="break-words text-3xl font-bold leading-tight sm:text-4xl">{post.title}</h1>}
            <CommunityPostHeader post={post} slug={community.slug} />
          </header>
          {post.kind === "article" ? <><CommunityMedia post={post} /><ArticleBody html={post.content} /></> :
            <><p className="whitespace-pre-wrap break-words leading-7">{post.content}</p><CommunityMedia post={post} /></>}
          <Engagement post={post} actions letters />
          {canModerate && username && <button className={button} onClick={() => { setWarning(true); }}>Warn author</button>}
          {canModerate && warning && username && <ConfirmAction title="Issue warning" description={warningRule} reason notFound="Member not found." close={() => setWarning(false)} run={async reason => {
            const profile = await getPublicProfile(username);
            const result = await warnCommunityMember(community.slug, profile.id, reason);
            if (typeof result.warning_count !== "number" || typeof result.is_suspended !== "boolean") throw new Error("Warning was not confirmed.");
            toast.success(`Warning issued. ${result.warning_count} total warnings.${result.is_suspended ? " This member is suspended." : ""}`);
          }} />}
        </article>
        {post.status === "approved" && <CommunityComments updatePost={result.refresh} key={post.id} postId={post.id} canModerate={canModerate} staff={isCommunityModerator(community.viewer_role)} canWrite={!community.viewer_is_suspended} />}
      </>;
    })()}
  </main>;
}

function chronological(a: CommunityCommentDto, b: CommunityCommentDto) {
  return Date.parse(a.created_at) - Date.parse(b.created_at);
}

function CommunityComments({ postId, canModerate, canWrite, staff, updatePost }: { updatePost: () => void; staff: boolean; postId: string; canModerate: boolean; canWrite: boolean }) {
  const endpoint = `communities/posts/${postId}/comments/`;
  const load = useCallback(() => getCommunityPostComments(postId), [postId]);
  const comments = usePaged(load, endpoint, "Comments are currently unavailable.");
  const [created, setCreated] = useState<CommunityCommentDto[]>([]);
  const [removed, setRemoved] = useState<Record<string, string | null>>({});
  const [reply, setReply] = useState<CommunityCommentDto>();
  const [removing, setRemoving] = useState<string>();
  const [text, setText] = useState("");
  const [anonymous, setAnonymous] = useState(true);

  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const rows = [...new Map([...created, ...comments.rows].map(comment => [comment.id, comment])).values()];
  const top = rows.filter(comment => !comment.parent && !(comment.id in removed)).sort(chronological);
  function item(comment: CommunityCommentDto, isReply: boolean) {
    return <article key={comment.id} className={`${isReply ? "ml-4 border-l border-theme pl-3 sm:ml-9" : "border-b border-theme pb-4"} space-y-2`}>
      <div className="flex flex-wrap items-center gap-2">
        <CommunityAuthor createdAt={comment.created_at} author={comment.author_info} anonymous={comment.is_anonymous} />
        {!canModerate && comment.can_remove === true && <details className="ml-auto">
          <summary className="cursor-pointer list-none px-2 text-lg" aria-label="Comment actions">&#8943;</summary>
          <ConfirmMutation action={isReply ? "Delete reply" : "Delete comment"}
            title={isReply ? "Delete this reply?" : "Delete this comment and its replies?"}
            description={isReply ? "This reply will be removed." : "Any replies will also be removed."}
            run={async () => {
              await deleteCommunityComment(comment.id);
              setRemoved(previous => ({ ...previous, [comment.id]: comment.parent ?? null }));
              if (reply?.id === comment.id) setReply(undefined);
              updatePost();
            }} />
        </details>}
        {canModerate && comment.can_remove !== false && <details className="ml-auto">
          <summary className="cursor-pointer list-none px-2 text-lg" aria-label="Comment actions">⋯</summary>
          <button className={button} onClick={() => setRemoving(comment.id)}>Remove</button>
        </details>}
      </div>
      <p className="whitespace-pre-wrap break-words text-sm leading-6">{comment.content}</p>
      {!isReply && canWrite && comment.can_reply !== false && <button className="text-sm font-medium text-purple-500" onClick={() => {
        setReply(comment);
        form.current?.scrollIntoView({ block: "nearest" });
        field.current?.focus({ preventScroll: true });
      }}>Reply</button>}
    </article>;
  }

  return <section className={`${panel} space-y-4`} aria-labelledby="community-comments">
    <h2 id="community-comments" className="text-xl font-bold">Comments</h2>
    {comments.error && <Feedback error={comments.error} retry={comments.refresh} />}
    {!comments.data && !comments.error && <Loading />}
    {comments.data && !top.length && <p className="text-sm text-muted">No comments yet.</p>}
    <div className="space-y-4">
      {top.map(comment => {
        const replies = rows.filter(row => row.parent === comment.id)
          .filter(row => !(row.id in removed)).sort(chronological);
        return <div key={comment.id} className="space-y-3">
          {item(comment, false)}
          {replies.map(row => item(row, true))}
          {typeof comment.replies_count === "number" && comment.replies_count > replies.length + Object.values(removed).filter(parent => parent === comment.id).length &&
            <p className="ml-4 text-xs text-muted">Some replies are currently unavailable.</p>}
        </div>;
      })}
    </div>
    {comments.next && <button className={button} disabled={comments.busy} onClick={() => void comments.more()}>{comments.busy ? "Loading…" : "Load more comments"}</button>}
    {!canWrite && <p className="text-sm text-muted">Commenting is unavailable during suspension.</p>}
    {comments.data && canWrite && <form ref={form} className="space-y-3" onSubmit={async event => {
      event.preventDefault();
      if (!text.trim() || lock.current) return;
      lock.current = true;
      setBusy(true);

      try {
        const comment = await createCommunityPostComment(postId, { content: text.trim(), parent: reply?.id ?? null, is_anonymous: !staff && anonymous });
        if (!comment.id || (comment.parent ?? null) !== (reply?.id ?? null)) throw new Error("Comment was not confirmed.");
        setCreated(previous => [...previous, comment]);
        updatePost();
        setReply(undefined);
        setText("");
        setAnonymous(true);
      } catch (error) { toast.error(communityError(error, "Commenting is currently unavailable.")); }
      finally { lock.current = false; setBusy(false); }
    }}>
      {reply && <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted"><span>Replying to {reply.is_anonymous || reply.author_info.type === "anonymous" ? "Anonymous" : reply.author_info.display} {!reply.is_anonymous && <RelationshipBadge author={reply.author_info} size={14} />}</span><button type="button" className={button} disabled={busy} onClick={() => setReply(undefined)}>Cancel reply</button></div>}
      <label className="block text-sm font-semibold">{reply ? "Your reply" : "Add a comment"}<textarea ref={field} className={`${input} mt-2`} rows={3} required maxLength={1000} disabled={busy} value={text} onChange={event => setText(event.target.value)} /></label>
      {!staff && <label className="flex items-center gap-2 text-sm"><input className="accent-purple-600" type="checkbox" checked={anonymous} disabled={busy} onChange={event => setAnonymous(event.target.checked)} /> Comment anonymously</label>}
      <button className={primary} disabled={busy || !text.trim()}>{busy ? "Sending…" : reply ? "Send reply" : "Post comment"}</button>
    </form>}
    {removing && <ConfirmAction title="Remove comment" reason close={() => setRemoving(undefined)} run={async reason => {
      await removeCommunityComment(removing, reason);
      updatePost();
      toast.success("Comment removed.");
      const parent = rows.find(row => row.id === removing)?.parent ?? null;
      setRemoved(previous => ({ ...previous, [removing]: parent }));
      if (reply?.id === removing) setReply(undefined);
    }} />}
  </section>;
}
