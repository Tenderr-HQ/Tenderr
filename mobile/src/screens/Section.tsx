import { ThemeChoice } from "@/components/ThemeChoice";
import { useToast } from "@/providers/Feedback";
import { View, Text, Pressable } from "react-native";
import { Link, router } from "expo-router";
import Bell from "lucide-react-native/icons/bell";
import UserRound from "lucide-react-native/icons/user-round";
import { useTheme, font } from "@/theme";
import { useSession } from "@/hooks/useSession";
import { session } from "@/auth/native";
import { Page, Brand, Panel, Action } from "@/components/Kit";
import { Identity } from "@/components/Identity";
import { useViewerState } from "@/providers/Viewer";

export default function Section({
  title,
  tab = false,
}: {
  title: string;
  tab?: boolean;
}) {
  const toast = useToast();
  const c = useTheme();
  const user = useSession();
  const unread = useViewerState()?.unread;
  if (user.status !== "ready") return null;
  const me = user.viewer;
  return (
    <Page>
      {tab && (
        <View className="flex-row items-center justify-between">
          <Brand />
          <View className="flex-row">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                "Notifications" + (unread ? ", " + unread + " unread" : "")
              }
              className="w-12 h-12 items-center justify-center"
              onPress={() => router.push("/notifications")}
            >
              <Bell color={c.text} size={22} />
              {!!unread && (
                <Text
                  style={{
                    position: "absolute",
                    top: 0,
                    right: 0,
                    borderRadius: 10,
                    backgroundColor: c.primary,
                    paddingHorizontal: 5,
                    color: "white",
                    fontSize: 11,
                  }}
                >
                  {unread}
                </Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="My profile"
              className="w-12 h-12 items-center justify-center"
              onPress={() => router.push("/profile")}
            >
              <UserRound color={c.text} size={22} />
            </Pressable>
          </View>
        </View>
      )}
      <Panel>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: font.bold, color: c.text, fontSize: 24 }}
        >
          {title}
        </Text>
        {title === "Account settings" ? (
          <ThemeChoice />
        ) : title === "My profile" ? (
          <>
            <Identity
              author={{
                display: me.display_name || me.username,
                type: "public",
                username: me.username,
                clickable: true,
                avatar_url: me.avatar_url,
                is_verified_admin: me.is_verified_admin,
              }}
            />
            <Link
              href="/my-posts"
              style={{ color: c.accent, paddingVertical: 12 }}
            >
              My posts
            </Link>
            <Link
              href="/letters"
              style={{ color: c.accent, paddingVertical: 12 }}
            >
              Letters
            </Link>
            <Link
              href="/settings"
              style={{ color: c.accent, paddingVertical: 12 }}
            >
              Account settings
            </Link>
            <Action
              secondary
              label="Sign out"
              onPress={async () => {
                await session.logout();
                toast("Signed out.");
              }}
            />
          </>
        ) : (
          <Text
            style={{ fontFamily: font.regular, color: c.muted, lineHeight: 22 }}
          >
            This screen is part of the navigation preview. Its content is still
            in development.
          </Text>
        )}
        {title === "Create a post" && (
          <Action
            secondary
            label="Close"
            onPress={() =>
              router.canGoBack() ? router.back() : router.replace("/home")
            }
          />
        )}
      </Panel>
      <View style={{ height: 72 }} />
    </Page>
  );
}
