import { useViewerState } from "@/providers/Viewer";
import { useState, useCallback } from "react";
import { View, Text, Pressable } from "react-native";
import { useTheme, font } from "@/theme";
import { session } from "@/auth/native";
import { isUUID } from "@/api/ids";
import type { CommentDto, PostDto, CreateCommentPayload } from "@/api/types";
import { Identity } from "@/components/Identity";
import { RelativeTimestamp } from "@/components/RelativeTimestamp";
import { Action } from "@/components/Kit";
import { useToast } from "@/providers/Feedback";
import { mask } from "./store";
import { Card } from "./Card";
import { Draft, Toggle } from "./Compose";
import { List } from "./List";

function Comment({
  row,
  select,
}: {
  row: CommentDto;
  select?: (row: CommentDto) => void;
}) {
  const c = useTheme();
  return (
    <View
      style={{
        backgroundColor: c.surface,
        padding: 14,
        gap: 8,
        borderRadius: 14,
        marginBottom: 8,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Identity compact author={row.author_info} />
        {row.is_op && row.is_anonymous && (
          <Text style={{ color: c.accent, fontFamily: font.bold }}>OP</Text>
        )}
        <RelativeTimestamp value={row.created_at} separator />
      </View>
      <Text
        selectable
        style={{ color: c.text, fontFamily: font.regular, lineHeight: 22 }}
      >
        {row.content}
      </Text>
      {select && !row.parent && (row.can_reply || row.replies_count > 0) && (
        <Pressable
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: "center" }}
          onPress={() => select(row)}
        >
          <Text style={{ color: c.accent, fontFamily: font.medium }}>
            {row.replies_count
              ? "View replies (" + row.replies_count + ")"
              : "Reply"}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
function Composer({
  post,
  parent,
  reload,
}: {
  post: PostDto;
  parent?: CommentDto;
  reload: () => void;
}) {
  const toast = useToast(),
    c = useTheme();
  const [text, set] = useState(""),
    [anonymous, hide] = useState(true);
  async function send() {
    if (
      !text.trim() ||
      !post.allow_comments ||
      (parent && (!parent.can_reply || parent.parent))
    )
      return;
    const payload: CreateCommentPayload = {
      content: text.trim(),
      is_anonymous: anonymous,
      ...(parent ? { parent: parent.id } : {}),
    };
    await session.request<CommentDto>(
      "POST",
      "posts/" + post.id + "/comments/create/",
      payload,
    );
    set("");
    hide(true);
    toast(parent ? "Reply submitted." : "Comment submitted.");
    reload();
  }
  return (
    <View
      style={{
        gap: 8,
        padding: 12,
        marginBottom: 12,
        borderRadius: 16,
        backgroundColor: c.surface,
      }}
    >
      <Draft
        label={parent ? "Write a reply" : "Write a comment"}
        text={text}
        set={set}
        limit={1000}
      />
      <Toggle
        label={parent ? "Reply anonymously" : "Comment anonymously"}
        value={anonymous}
        set={hide}
      />
      {!anonymous && (
        <Text style={{ color: c.muted }}>Your profile will be visible.</Text>
      )}
      <Action
        disabled={!text.trim()}
        label={parent ? "Send reply" : "Send comment"}
        onPress={send}
      />
    </View>
  );
}
export function Comments({ post }: { post: PostDto }) {
  const [parent, select] = useState<CommentDto>(),
    [revision, refresh] = useState(0);
  const id = post.id,
    parentId = parent?.id ?? null;
  const { feed } = useViewerState()!;
  const reconcile = useCallback(
    (rows: CommentDto[]) => {
      if (!parentId)
        feed.reconcileComments(
          id,
          rows.reduce((sum, row) => sum + 1 + row.replies_count, 0),
        );
    },
    [feed, id, parentId],
  );
  const normalize = useCallback(
    (rows: CommentDto[]) =>
      rows
        .filter(
          (row) => isUUID(row.id) && row.post === id && row.parent === parentId,
        )
        .map((row) => ({
          ...row,
          author_info: mask(row.author_info, row.is_anonymous !== false),
        })),
    [id, parentId],
  );
  return (
    <List<CommentDto>
      key={(parentId ?? id) + ":" + revision}
      path={
        parent
          ? "posts/comments/" + parent.id + "/replies/"
          : "posts/" + id + "/comments/"
      }
      disabled={!post.allow_comments}
      normalize={normalize}
      onComplete={reconcile}
      header={
        <>
          {parent ? (
            <View style={{ gap: 8 }}>
              <Action
                secondary
                label="Back to comments"
                onPress={() => select(undefined)}
              />
              <Comment row={parent} />
            </View>
          ) : (
            <Card id={id} detail />
          )}
          {post.allow_comments && (!parent || parent.can_reply) && (
            <Composer
              post={post}
              parent={parent}
              reload={() => refresh((n) => n + 1)}
            />
          )}
        </>
      }
      render={(row) => (
        <Comment row={row} select={parent ? undefined : select} />
      )}
      empty={
        !post.allow_comments
          ? "Comments are turned off."
          : parent
            ? "No replies yet."
            : "No comments yet."
      }
    />
  );
}
