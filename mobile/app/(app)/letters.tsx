import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { List } from "@/feed/List";
import { Action } from "@/components/Kit";
import { RelativeTimestamp } from "@/components/RelativeTimestamp";
import { useTheme, font } from "@/theme";
import { session } from "@/auth/native";
import { isUUID } from "@/api/ids";
import type { LetterDto } from "@/api/types";
type Letter = Pick<
  LetterDto,
  "id" | "content" | "created_at" | "is_read" | "post_preview"
>;
function normalize(rows: LetterDto[]) {
  return rows
    .filter((v) => isUUID(v.id))
    .map(({ id, content, created_at, is_read, post_preview }) => ({
      id,
      content,
      created_at,
      is_read,
      post_preview,
    }));
}
function Item({ letter, selected }: { letter: Letter; selected: boolean }) {
  const c = useTheme(),
    [expanded, show] = useState(selected),
    [marked, mark] = useState(false);
  const unread = !letter.is_read && !marked;
  return (
    <View
      style={{
        backgroundColor: c.surface,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        gap: 10,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => show(!expanded)}
        style={{ gap: 8, minHeight: 48 }}
      >
        <Text
          style={{ fontFamily: font.bold, color: unread ? c.accent : c.text }}
        >
          {unread ? "Unread · " : ""}Anonymous letter
        </Text>
        <RelativeTimestamp value={letter.created_at} />
        <Text style={{ color: c.muted }} numberOfLines={2}>
          On your post “{letter.post_preview.snippet}”
        </Text>
        <Text
          numberOfLines={expanded ? undefined : 2}
          style={{ color: c.text, fontFamily: font.regular, lineHeight: 22 }}
        >
          {letter.content}
        </Text>
      </Pressable>
      {unread && (
        <Action
          secondary
          label="Mark as read"
          onPress={async () => {
            const result = await session.request<{ is_read: boolean }>(
              "POST",
              "posts/letters/" + letter.id + "/read/",
              {},
            );
            if (result.is_read) mark(true);
          }}
        />
      )}
    </View>
  );
}
export default function Letters() {
  const { letter } = useLocalSearchParams<{ letter?: string }>();
  return (
    <List<Letter, LetterDto>
      path="posts/letters/inbox/"
      normalize={normalize}
      empty="No letters yet."
      render={(row) => <Item letter={row} selected={letter === row.id} />}
    />
  );
}
