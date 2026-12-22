import { useLocalSearchParams } from "expo-router";
import { View, Text, ActivityIndicator } from "react-native";
import { useEffect, useSyncExternalStore, useState } from "react";
import { Comments } from "@/feed/Comments";
import { isUUID } from "@/api/ids";
import { Action } from "@/components/Kit";
import { session } from "@/auth/native";
import { useViewerState } from "@/providers/Viewer";
import { errorText } from "@/providers/Feedback";
import { useTheme } from "@/theme";
import type { PostDto } from "@/api/types";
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
    if (!isUUID(id)) {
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
  return <Comments key={id} post={p} />;
}
