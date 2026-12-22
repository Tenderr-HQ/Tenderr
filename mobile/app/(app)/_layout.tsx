import { Stack } from "expo-router";
import { ViewerProvider } from "@/providers/Viewer";
import { useSession } from "@/hooks/useSession";
import { useTheme } from "@/theme";

export default function ProtectedLayout() {
  const state = useSession();
  const c = useTheme();
  if (state.status !== "ready") return null;
  return (
    <ViewerProvider key={state.viewer.id}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.text,
          contentStyle: { backgroundColor: c.background },
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="create-post"
          options={{ title: "Create a post", presentation: "modal" }}
        />
        <Stack.Screen name="post/[id]" options={{ title: "Post" }} />
        <Stack.Screen name="user/[username]" options={{ title: "Profile" }} />
        <Stack.Screen name="profile" options={{ title: "My profile" }} />
        <Stack.Screen
          name="notifications"
          options={{ title: "Notifications" }}
        />
        <Stack.Screen name="my-posts" options={{ title: "My posts" }} />
        <Stack.Screen name="letters" options={{ title: "Letters" }} />
        <Stack.Screen name="settings" options={{ title: "Account settings" }} />
      </Stack>
    </ViewerProvider>
  );
}
