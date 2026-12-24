import { router } from "expo-router";
import { Action } from "@/components/Kit";
import { useCallback } from "react";
import { List } from "@/feed/List";
import { Card } from "@/feed/Card";
import { useViewerState } from "@/providers/Viewer";
import type { PostDto } from "@/api/types";
import { isUUID } from "@/api/ids";
export default function Mine() {
  const { feed } = useViewerState()!;
  const normalize = useCallback(
    (rows: PostDto[], start: number) => {
      const own = rows.filter((p) => p.is_mine === true && isUUID(p.id));
      feed.merge(own, start);
      return own.map(({ id }) => ({ id }));
    },
    [feed],
  );
  return (
    <List<Pick<PostDto, "id">, PostDto>
      header={
        <Action
          label="Create a post"
          onPress={() => router.push("/create-post")}
        />
      }
      path="posts/mine/"
      normalize={normalize}
      refreshOnFocus
      visible={({ id }) => !!feed.get(id)}
      empty="You haven’t posted yet."
      render={({ id }) => <Card id={id} />}
    />
  );
}
