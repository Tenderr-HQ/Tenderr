import { useCallback, useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Bell from "lucide-react-native/icons/bell";
import Menu from "lucide-react-native/icons/menu";
import { router, useFocusEffect } from "expo-router";
import { Brand, Action } from "@/components/Kit";
import { useViewerState } from "@/providers/Viewer";
import { useToast } from "@/providers/Feedback";
import { session } from "@/auth/native";
import { useTheme, font } from "@/theme";
import type { PostDto } from "@/api/types";
import { Card } from "./Card";
import { List } from "./List";
const tabs = {
  for_you: "For You",
  most_discussed: "Most Discussed",
  latest: "Latest",
  recommended: "Recommended",
};
export default function Home({ saved = false }: { saved?: boolean }) {
  const toast = useToast();
  const { unread, feed } = useViewerState()!,
    c = useTheme();
  const [tab, select] = useState("for_you"),
    [menu, toggle] = useState(false);
  const [publication, update] = useState(feed.publications);
  useFocusEffect(
    useCallback(() => {
      if (!saved) update(feed.publications());
    }, [feed, saved]),
  );
  const normalize = useCallback(
    (rows: PostDto[], start: number) => {
      feed.merge(rows, start);
      return rows.map(({ id }) => ({ id }));
    },
    [feed],
  );
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: c.background }}
    >
      <View style={{ backgroundColor: c.surface, paddingHorizontal: 12 }}>
        <View className="flex-row items-center justify-between">
          {saved ? (
            <Text
              style={{ fontFamily: font.bold, color: c.text, fontSize: 22 }}
            >
              Saved
            </Text>
          ) : (
            <Brand />
          )}
          <View className="flex-row">
            <Pressable
              accessibilityLabel="Notifications"
              style={{ padding: 12 }}
              onPress={() => router.push("/notifications")}
            >
              <Bell size={22} color={c.text} />
              {!!unread && (
                <Text
                  style={{
                    position: "absolute",
                    right: 0,
                    top: 2,
                    backgroundColor: c.primary,
                    color: "white",
                    fontSize: 11,
                    borderRadius: 10,
                    paddingHorizontal: 4,
                  }}
                >
                  {unread > 99 ? "99+" : unread}
                </Text>
              )}
            </Pressable>
            <Pressable
              accessibilityLabel="Account menu"
              style={{ padding: 12 }}
              onPress={() => toggle(!menu)}
            >
              <Menu color={c.text} size={22} />
            </Pressable>
          </View>
        </View>
        {menu && (
          <View style={{ gap: 6, paddingBottom: 10 }}>
            {(["profile", "my-posts", "settings", "letters"] as const).map(
              (route) => (
                <Action
                  key={route}
                  secondary
                  label={
                    route === "profile"
                      ? "My profile"
                      : route === "my-posts"
                        ? "My posts"
                        : route === "settings"
                          ? "Settings"
                          : "Letters"
                  }
                  onPress={() => {
                    toggle(false);
                    router.push(
                      ("/" + route) as
                        | "/my-posts"
                        | "/profile"
                        | "/settings"
                        | "/letters",
                    );
                  }}
                />
              ),
            )}
            <Action
              label="Sign out"
              onPress={async () => {
                await session.logout();
                toast("Signed out.");
              }}
            />
          </View>
        )}
        {!saved && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {Object.entries(tabs).map(([key, label]) => (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: key === tab }}
                key={key}
                onPress={() => select(key)}
                style={{
                  padding: 13,
                  borderBottomWidth: 2,
                  borderColor: key === tab ? c.primary : "transparent",
                }}
              >
                <Text
                  style={{
                    fontFamily: font.medium,
                    color: key === tab ? c.accent : c.muted,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
      <List<Pick<PostDto, "id">, PostDto>
        key={tab + publication}
        path={saved ? "posts/saved/" : "posts/?tab=" + tab}
        refreshOnFocus={saved}
        visible={({ id }) => {
          const p = feed.get(id);
          return !!p && (!saved || p.is_saved);
        }}
        normalize={normalize}
        render={(p) => <Card saved={saved} id={p.id} />}
        empty={saved ? "No saved posts yet." : "No posts yet."}
      />
    </SafeAreaView>
  );
}
