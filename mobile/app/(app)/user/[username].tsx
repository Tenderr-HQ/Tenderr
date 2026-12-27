import { useLocalSearchParams } from "expo-router";
import { Text, ActivityIndicator } from "react-native";
import { Stand, useProfile } from "@/feed/Card";
import { Identity } from "@/components/Identity";
import { Page, Panel, Action } from "@/components/Kit";
import { useTheme } from "@/theme";
import { useSession } from "@/hooks/useSession";
export default function Profile() {
  const { username } = useLocalSearchParams<{ username: string }>();
  const name =
    typeof username === "string" && /^[a-z0-9_.-]+$/i.test(username)
      ? username.toLowerCase()
      : undefined;
  const {
    profile: p,
    failure,
    retry,
  } = useProfile(name ? username : undefined);
  const c = useTheme(),
    state = useSession();
  return (
    <Page>
      <Panel>
        {p && name ? (
          <>
            <Identity
              author={{
                type: "public",
                clickable: true,
                display: p.display_name || name,
                username: name,
                avatar_url: p.avatar_url,
                is_verified_admin: p.is_verified_admin,
              }}
            />
            <Text style={{ color: c.muted }}>@{p.username}</Text>
            <Text style={{ color: c.text }}>{p.bio}</Text>
            {state.status === "ready" &&
              state.viewer.username.toLowerCase() !== name && (
                <Stand name={name} />
              )}
          </>
        ) : failure || !name ? (
          <>
            <Text style={{ color: c.text }}>
              {failure || "Profile unavailable."}
            </Text>
            {name && <Action label="Retry" onPress={retry} />}
          </>
        ) : (
          <ActivityIndicator />
        )}
      </Panel>
    </Page>
  );
}
