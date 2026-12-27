import { View, Pressable, Text } from "react-native";
import { font, useTheme, usePreference, setPreference } from "@/theme";
export function ThemeChoice() {
  const c = useTheme();
  const selected = usePreference();
  return (
    <View
      accessibilityLabel="Appearance"
      style={{
        flexDirection: "row",
        alignSelf: "center",
        padding: 3,
        backgroundColor: c.elevated,
        borderRadius: 14,
      }}
    >
      {(["light", "dark", "system"] as const).map((mode) => (
        <Pressable
          key={mode}
          accessibilityRole="button"
          accessibilityState={{ selected: mode === selected }}
          onPress={() => setPreference(mode)}
          style={{
            backgroundColor: mode === selected ? c.surface : undefined,
            borderRadius: 11,
            paddingHorizontal: 14,
            minHeight: 44,
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              color: mode === selected ? c.accent : c.muted,
              fontFamily: font.medium,
              fontSize: 13,
              textTransform: "capitalize",
            }}
          >
            {mode}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
