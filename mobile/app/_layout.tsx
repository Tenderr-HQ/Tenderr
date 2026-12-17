import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";
import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { useFonts } from "expo-font";
import { Inter_400Regular } from "@expo-google-fonts/inter/400Regular";
import { Inter_500Medium } from "@expo-google-fonts/inter/500Medium";
import { Inter_700Bold } from "@expo-google-fonts/inter/700Bold";
import { ActivityIndicator, View } from "react-native";
import { session } from "@/auth/native";
import { useSession } from "@/hooks/useSession";
import { useTheme } from "@/theme";
import { FeedbackProvider } from "@/providers/Feedback";

export default function Layout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_700Bold,
  });
  const { status } = useSession();
  const c = useTheme();
  useEffect(() => {
    void session.check();
  }, []);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="auto" />
        <FeedbackProvider>
          {(!loaded && !error) || status === "loading" ? (
            <View
              style={{
                flex: 1,
                backgroundColor: c.background,
                justifyContent: "center",
              }}
            >
              <ActivityIndicator color={c.primary} />
            </View>
          ) : (
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: c.background },
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="verify-email" />
              <Stack.Protected guard={status === "guest"}>
                <Stack.Screen name="(auth)" />
              </Stack.Protected>
              <Stack.Protected guard={status === "ready"}>
                <Stack.Screen name="(app)" />
              </Stack.Protected>
            </Stack>
          )}
        </FeedbackProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
