import { Tabs, router } from "expo-router";
import Home from "lucide-react-native/icons/house";
import Compass from "lucide-react-native/icons/compass";
import Plus from "lucide-react-native/icons/plus";
import Bookmark from "lucide-react-native/icons/bookmark";
import Users from "lucide-react-native/icons/users";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, font } from "@/theme";

export default function BottomNavigation() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      safeAreaInsets={{ bottom: 0 }}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarStyle: {
          position: "absolute",
          bottom: insets.bottom + 12,
          marginHorizontal: 12,
          height: 70,
          borderRadius: 18,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderTopWidth: 1,
          borderColor: c.border,
          borderTopColor: c.border,
          paddingVertical: 8,
        },
        tabBarLabelStyle: { fontFamily: font.medium, fontSize: 10 },
        tabBarLabelPosition: "below-icon",
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => <Home color={color} size={20} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: "Explore",
          tabBarIcon: ({ color }) => <Compass color={color} size={20} />,
        }}
      />
      <Tabs.Screen
        name="create"
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.push("/create-post");
          },
        }}
        options={{
          title: "Create",
          tabBarAccessibilityLabel: "Create a post",
          tabBarIcon: () => (
            <LinearGradient
              colors={["#a855f7", "#7e22ce"]}
              style={{
                width: 48,
                height: 48,
                borderRadius: 16,
                marginTop: -18,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Plus color="white" size={24} strokeWidth={2.5} />
            </LinearGradient>
          ),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          title: "Saved",
          tabBarIcon: ({ color, focused }) => (
            <Bookmark color={color} fill={focused ? color : "none"} size={20} />
          ),
        }}
      />
      <Tabs.Screen
        name="communities"
        options={{
          title: "Communities",
          tabBarIcon: ({ color }) => <Users color={color} size={20} />,
        }}
      />
    </Tabs>
  );
}
