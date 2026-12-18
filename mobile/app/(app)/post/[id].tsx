import { useLocalSearchParams } from "expo-router";
import { View, Text, ActivityIndicator } from "react-native";
import { useEffect, useSyncExternalStore, useState } from "react";
import { Card } from "@/feed/Card";
import { List } from "@/feed/List";
import { mask } from "@/feed/store";
import { Identity } from "@/components/Identity";
import { Action } from "@/components/Kit";
import { RelativeTimestamp } from "@/components/RelativeTimestamp";
import { session } from "@/auth/native";
import { useViewerState } from "@/providers/Viewer";
import { errorText } from "@/providers/Feedback";
import { useTheme } from "@/theme";
import type { CommentDto, PostDto } from "@/api/types";
function normalize(rows: CommentDto[]) {
  return rows.map((row) => ({
    ...row,
    author_info: mask(row.author_info, row.is_anonymous),
  }));
}
export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { feed } = useViewerState()!,
    c = useTheme();
  const p = useSyncExternalStore(feed.subscribe, () => feed.get(id));
  const [error, fail] = useState(""),
    [attempt, retry] = useState(0);
  const cached = !!p;
  useEffect(() => {
    if (cached) return;
    if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id)) {
      fail("Post unavailable.");
      return;
    }
    const controller = new AbortController(),
      start = feed.revision();
    fail("");
    session
      .request<PostDto>(
        "GET",
        "posts/" + id + "/",
        undefined,
        controller.signal,
      )
      .then((row) => {
        if (controller.signal.aborted) return;
        if (row.id === id) feed.merge([row], start);
        if (!feed.get(id)) fail("Post unavailable.");
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(errorText(e));
      });
    return () => controller.abort();
  }, [id, feed, cached, attempt]);
  if (!p)
    return error ? (
      <View>
        <Text style={{ color: c.text }}>{error}</Text>
        <Action label="Retry" onPress={() => retry((n) => n + 1)} />
      </View>
    ) : (
      <ActivityIndicator />
    );
  return (
    <List<CommentDto>
      disabled={!p.allow_comments}
      key={id}
      path={"posts/" + id + "/comments/"}
      normalize={normalize}
      header={<Card id={id} detail />}
      empty={p.allow_comments ? "No comments yet." : "Comments are turned off."}
      render={(row) => (
        <View style={{ backgroundColor: c.surface, padding: 12, gap: 8 }}>
          <Identity compact author={row.author_info} />
          <RelativeTimestamp value={row.created_at} />
          <Text style={{ color: c.text }}>{row.content}</Text>
        </View>
      )}
    />
  );
}
